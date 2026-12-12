#include <jni.h>
#include <android/log.h>
#include <linux/input.h>
#include <dirent.h>
#include <fcntl.h>
#include <poll.h>
#include <pthread.h>
#include <sys/ioctl.h>
#include <unistd.h>
#include <atomic>
#include <cstring>
#include <cstdio>
#include <vector>
#include <ctime>

#define LOG_TAG "ShieldTouchNDK"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, LOG_TAG, __VA_ARGS__)
#define LOGW(...) __android_log_print(ANDROID_LOG_WARN, LOG_TAG, __VA_ARGS__)

namespace {

constexpr int kMaxSlots = 10;
constexpr int kIntsPerPointer = 6; // [action, slot, trackingId, x, y, touching]

constexpr int kActionDown = 0;
constexpr int kActionMove = 2;
constexpr int kActionUp   = 1;

struct TouchDevice {
    int fd = -1;
    int32_t minX = 0;
    int32_t maxX = 1;
    int32_t minY = 0;
    int32_t maxY = 1;
    int currentSlot = 0;
    int32_t trackingIds[kMaxSlots]{};
    int32_t posX[kMaxSlots]{};
    int32_t posY[kMaxSlots]{};
    bool dirty[kMaxSlots]{};
    bool wasDown[kMaxSlots]{};
};

std::atomic<bool> gRunning{false};
pthread_t gThread{};
bool gThreadStarted = false;
JavaVM* gJvm = nullptr;
jobject gCallbackRef = nullptr;
jmethodID gOnTouchFrameMid = nullptr;

bool testBit(const uint8_t* bits, int bit) {
    return (bits[bit / 8] & (1u << (bit % 8))) != 0;
}

int64_t nowMs() {
    struct timespec ts{};
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return static_cast<int64_t>(ts.tv_sec) * 1000LL + (ts.tv_nsec / 1000000LL);
}

std::vector<TouchDevice> openTouchDevices() {
    std::vector<TouchDevice> devices;
    DIR* dir = opendir("/dev/input");
    if (!dir) {
        LOGW("Failed to open /dev/input");
        return devices;
    }

    struct dirent* ent = nullptr;
    while ((ent = readdir(dir)) != nullptr) {
        if (std::strncmp(ent->d_name, "event", 5) != 0) continue;

        char path[256];
        std::snprintf(path, sizeof(path), "/dev/input/%s", ent->d_name);
        int fd = open(path, O_RDONLY | O_NONBLOCK | O_CLOEXEC);
        if (fd < 0) continue;

        uint8_t evBits[(EV_MAX + 7) / 8]{};
        uint8_t absBits[(ABS_MAX + 7) / 8]{};
        if (ioctl(fd, EVIOCGBIT(0, sizeof(evBits)), evBits) < 0 ||
            !testBit(evBits, EV_ABS) ||
            ioctl(fd, EVIOCGBIT(EV_ABS, sizeof(absBits)), absBits) < 0) {
            close(fd);
            continue;
        }

        if (!testBit(absBits, ABS_MT_POSITION_X) || !testBit(absBits, ABS_MT_POSITION_Y)) {
            close(fd);
            continue;
        }

        struct input_absinfo absX{}, absY{};
        if (ioctl(fd, EVIOCGABS(ABS_MT_POSITION_X), &absX) < 0 ||
            ioctl(fd, EVIOCGABS(ABS_MT_POSITION_Y), &absY) < 0) {
            close(fd);
            continue;
        }

        if (ioctl(fd, EVIOCGRAB, 1) < 0) {
            LOGW("EVIOCGRAB failed for %s", path);
            close(fd);
            continue;
        }

        TouchDevice dev{};
        dev.fd = fd;
        dev.minX = absX.minimum;
        dev.maxX = (absX.maximum > absX.minimum) ? absX.maximum : (absX.minimum + 1);
        dev.minY = absY.minimum;
        dev.maxY = (absY.maximum > absY.minimum) ? absY.maximum : (absY.minimum + 1);
        for (int i = 0; i < kMaxSlots; ++i) {
            dev.trackingIds[i] = -1;
        }

        LOGI("Grabbed touchscreen %s (%d..%d x %d..%d)", path, dev.minX, dev.maxX, dev.minY, dev.maxY);
        devices.push_back(dev);
    }

    closedir(dir);
    return devices;
}

void closeTouchDevices(std::vector<TouchDevice>& devices) {
    for (auto& d : devices) {
        if (d.fd >= 0) {
            ioctl(d.fd, EVIOCGRAB, 0);
            close(d.fd);
            d.fd = -1;
        }
    }
    devices.clear();
}

void flushFrame(JNIEnv* env, TouchDevice& dev) {
    int payload[kMaxSlots * kIntsPerPointer]{};
    int count = 0;

    for (int s = 0; s < kMaxSlots; ++s) {
        bool downNow = dev.trackingIds[s] >= 0;
        bool wasDown = dev.wasDown[s];
        if (!downNow && !wasDown) continue;
        if (!dev.dirty[s] && downNow == wasDown) continue;

        int action = kActionMove;
        if (downNow && !wasDown) {
            action = kActionDown;
        } else if (!downNow && wasDown) {
            action = kActionUp;
        }

        int base = count * kIntsPerPointer;
        payload[base + 0] = action;
        payload[base + 1] = s;
        payload[base + 2] = dev.trackingIds[s];
        payload[base + 3] = dev.posX[s] - dev.minX;
        payload[base + 4] = dev.posY[s] - dev.minY;
        payload[base + 5] = downNow ? 1 : 0;

        dev.wasDown[s] = downNow;
        dev.dirty[s] = false;
        count++;
    }

    if (count == 0 || !gCallbackRef || !gOnTouchFrameMid) return;

    jintArray arr = env->NewIntArray(count * kIntsPerPointer);
    if (!arr) return;
    env->SetIntArrayRegion(arr, 0, count * kIntsPerPointer, payload);
    env->CallVoidMethod(
        gCallbackRef,
        gOnTouchFrameMid,
        arr,
        count,
        dev.maxX - dev.minX,
        dev.maxY - dev.minY,
        static_cast<jlong>(nowMs())
    );
    env->DeleteLocalRef(arr);
}

void* grabLoop(void*) {
    JNIEnv* env = nullptr;
    if (gJvm->AttachCurrentThread(&env, nullptr) != JNI_OK || !env) {
        gRunning = false;
        return nullptr;
    }

    auto devices = openTouchDevices();
    if (devices.empty()) {
        LOGW("No grabbable touchscreen devices found");
        gJvm->DetachCurrentThread();
        gRunning = false;
        return nullptr;
    }

    std::vector<struct pollfd> pfds(devices.size());
    for (size_t i = 0; i < devices.size(); ++i) {
        pfds[i].fd = devices[i].fd;
        pfds[i].events = POLLIN;
        pfds[i].revents = 0;
    }

    struct input_event ev{};
    while (gRunning.load()) {
        int rc = poll(pfds.data(), static_cast<nfds_t>(pfds.size()), 50);
        if (rc <= 0) continue;

        for (size_t i = 0; i < devices.size(); ++i) {
            if ((pfds[i].revents & POLLIN) == 0) continue;
            auto& dev = devices[i];
            while (read(dev.fd, &ev, sizeof(ev)) == sizeof(ev)) {
                if (ev.type == EV_ABS) {
                    int s = (dev.currentSlot >= 0 && dev.currentSlot < kMaxSlots) ? dev.currentSlot : 0;
                    switch (ev.code) {
                        case ABS_MT_SLOT:
                            if (ev.value >= 0 && ev.value < kMaxSlots) {
                                dev.currentSlot = ev.value;
                            }
                            break;
                        case ABS_MT_TRACKING_ID:
                            dev.trackingIds[s] = ev.value;
                            dev.dirty[s] = true;
                            break;
                        case ABS_MT_POSITION_X:
                            dev.posX[s] = ev.value;
                            dev.dirty[s] = true;
                            break;
                        case ABS_MT_POSITION_Y:
                            dev.posY[s] = ev.value;
                            dev.dirty[s] = true;
                            break;
                        default:
                            break;
                    }
                } else if (ev.type == EV_SYN && ev.code == SYN_REPORT) {
                    flushFrame(env, dev);
                }
            }
        }
    }

    closeTouchDevices(devices);
    gJvm->DetachCurrentThread();
    return nullptr;
}

} // namespace

extern "C" JNIEXPORT jboolean JNICALL
Java_com_shieldxyz_touch_service_TouchEngineService_nativeStartGrabbing(
    JNIEnv* env,
    jobject thiz
) {
    if (gRunning.load()) return JNI_TRUE;
    if (!gJvm) env->GetJavaVM(&gJvm);

    if (gCallbackRef) {
        env->DeleteGlobalRef(gCallbackRef);
        gCallbackRef = nullptr;
    }
    gCallbackRef = env->NewGlobalRef(thiz);
    jclass cls = env->GetObjectClass(thiz);
    gOnTouchFrameMid = env->GetMethodID(cls, "onTouchFrame", "([IIIIJ)V");
    env->DeleteLocalRef(cls);

    if (!gOnTouchFrameMid) {
        LOGW("Could not locate onTouchFrame method");
        return JNI_FALSE;
    }

    gRunning = true;
    if (pthread_create(&gThread, nullptr, grabLoop, nullptr) != 0) {
        gRunning = false;
        return JNI_FALSE;
    }
    gThreadStarted = true;
    return JNI_TRUE;
}

extern "C" JNIEXPORT void JNICALL
Java_com_shieldxyz_touch_service_TouchEngineService_nativeStopGrabbing(
    JNIEnv* /*env*/,
    jobject /*thiz*/
) {
    gRunning = false;
    if (gThreadStarted) {
        pthread_join(gThread, nullptr);
        gThreadStarted = false;
    }
    if (gCallbackRef) {
        env->DeleteGlobalRef(gCallbackRef);
        gCallbackRef = nullptr;
    }
    gOnTouchFrameMid = nullptr;
}
