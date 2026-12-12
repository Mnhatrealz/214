package com.shieldxyz.touch.service

import android.annotation.SuppressLint
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import android.util.Log
import android.view.InputDevice
import android.view.InputEvent
import android.view.MotionEvent
import android.view.Surface
import com.shieldxyz.touch.ITouchEngineService
import com.shieldxyz.touch.engine.ShieldConfig
import com.shieldxyz.touch.engine.ShieldSensitivityMath
import org.lsposed.hiddenapibypass.HiddenApiBypass
import java.lang.reflect.Method
import java.util.concurrent.atomic.AtomicBoolean

class TouchEngineService : ITouchEngineService.Stub() {

    companion object {
        private const val TAG = "ShieldTouchService"
        private const val INTS_PER_POINTER = 6
        private const val ACTION_DOWN = 0
        private const val ACTION_UP = 1
        private const val ACTION_MOVE = 2

        init {
            try {
                System.loadLibrary("shield_touch_engine")
            } catch (t: Throwable) {
                Log.e(TAG, "Failed to load native engine", t)
            }
        }
    }

    private val running = AtomicBoolean(false)
    @Volatile
    private var config = ShieldConfig()
    private val math = ShieldSensitivityMath()

    private var iInputManager: Any? = null
    private var injectMethod: Method? = null
    private var getDisplayInfoMethod: Method? = null
    private var displayManagerGlobal: Any? = null

    private val slotDown = BooleanArray(10)
    private val slotOutX = FloatArray(10)
    private val slotOutY = FloatArray(10)
    private var downTimeMs: Long = 0L

    init {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            try {
                HiddenApiBypass.addHiddenApiExemptions("")
            } catch (t: Throwable) {
                Log.w(TAG, "HiddenApiBypass warning: ${t.message}")
            }
        }
        initSystemServices()
    }

    @SuppressLint("PrivateApi")
    private fun initSystemServices() {
        try {
            val smClass = Class.forName("android.os.ServiceManager")
            val getService = smClass.getDeclaredMethod("getService", String::class.java)
            val inputBinder = getService.invoke(null, "input") as? IBinder ?: return
            val stubClass = Class.forName("android.hardware.input.IInputManager\$Stub")
            val asInterface = stubClass.getDeclaredMethod("asInterface", IBinder::class.java)
            val mgr = asInterface.invoke(null, inputBinder) ?: return
            iInputManager = mgr
            injectMethod = mgr.javaClass.getMethod("injectInputEvent", InputEvent::class.java, java.lang.Integer.TYPE)

            val dmgClass = Class.forName("android.hardware.display.DisplayManagerGlobal")
            val getInstance = dmgClass.getDeclaredMethod("getInstance")
            displayManagerGlobal = getInstance.invoke(null)
            getDisplayInfoMethod = dmgClass.getMethod("getDisplayInfo", java.lang.Integer.TYPE)
        } catch (t: Throwable) {
            Log.e(TAG, "Failed initializing hidden input/display managers", t)
        }
    }

    override fun startEngine(configJson: String?) {
        config = ShieldConfig.fromJson(configJson)
        if (running.get()) return
        math.resetAll()
        slotDown.fill(false)
        val ok = try {
            nativeStartGrabbing()
        } catch (t: Throwable) {
            Log.e(TAG, "nativeStartGrabbing threw", t)
            false
        }
        running.set(ok)
    }

    override fun stopEngine() {
        if (running.compareAndSet(true, false)) {
            try {
                nativeStopGrabbing()
            } catch (t: Throwable) {
                Log.e(TAG, "nativeStopGrabbing threw", t)
            }
        }
        math.resetAll()
        slotDown.fill(false)
    }

    override fun updateConfig(configJson: String?) {
        config = ShieldConfig.fromJson(configJson)
    }

    override fun isRunning(): Boolean = running.get()

    override fun applyFreeFireOptimization(
        perfMode: Boolean,
        touchBoost: Boolean,
        targetPkg: String?
    ): String {
        val log = mutableListOf<String>()
        if (touchBoost) {
            runShellCmd("settings put system pointer_speed 7")
            log += "Pointer Speed tối đa"
        }
        if (perfMode && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val pkg = if (targetPkg.isNullOrBlank()) "com.dts.freefireth" else targetPkg
            runShellCmd("cmd game mode performance $pkg")
            runShellCmd("cmd game mode performance com.dts.freefiremax")
            log += "Game Mode Performance"
        }
        return if (log.isEmpty()) "Đã lưu cấu hình" else "Đã bật: ${log.joinToString(" + ")}"
    }

    override fun destroy() {
        stopEngine()
        System.exit(0)
    }

    private fun runShellCmd(cmd: String) {
        try {
            Runtime.getRuntime().exec(arrayOf("sh", "-c", cmd)).waitFor()
        } catch (t: Throwable) {
            Log.w(TAG, "Shell command failed ($cmd): ${t.message}")
        }
    }

    /**
     * Called directly from native grabLoop thread via JNI.
     */
    @Suppress("unused")
    fun onTouchFrame(
        flatFrame: IntArray,
        pointerCount: Int,
        rawMaxX: Int,
        rawMaxY: Int,
        timestampMs: Long
    ) {
        if (!running.get() || pointerCount <= 0) return

        val cfg = config
        val (dispW, dispH, rotation) = queryDisplayGeometry(cfg.screenWidth, cfg.screenHeight)
        val safeMaxX = rawMaxX.coerceAtLeast(1).toFloat()
        val safeMaxY = rawMaxY.coerceAtLeast(1).toFloat()
        val eventTime = SystemClock.uptimeMillis()

        for (i in 0 until pointerCount) {
            val base = i * INTS_PER_POINTER
            if (base + 5 >= flatFrame.size) break

            val action = flatFrame[base]
            val slot = flatFrame[base + 1].coerceIn(0, 9)
            val rawX = flatFrame[base + 3].toFloat()
            val rawY = flatFrame[base + 4].toFloat()

            val (mappedX, mappedY) = mapRawToDisplay(rawX, rawY, safeMaxX, safeMaxY, dispW, dispH, rotation)

            when (action) {
                ACTION_DOWN -> {
                    val res = math.onDown(slot, mappedX, mappedY, timestampMs)
                    val firstPointer = !hasAnyPointerDown()
                    slotDown[slot] = true
                    slotOutX[slot] = res.outX
                    slotOutY[slot] = res.outY
                    if (firstPointer) {
                        downTimeMs = eventTime
                        injectMultiTouch(MotionEvent.ACTION_DOWN, eventTime)
                    } else {
                        val idx = pointerIndexForSlot(slot)
                        injectMultiTouch(
                            MotionEvent.ACTION_POINTER_DOWN or (idx shl MotionEvent.ACTION_POINTER_INDEX_SHIFT),
                            eventTime
                        )
                    }
                }

                ACTION_MOVE -> {
                    val res = math.onMove(slot, mappedX, mappedY, timestampMs, dispW, dispH, cfg)
                    if (res.reanchored && slotDown[slot]) {
                        val idx = pointerIndexForSlot(slot)
                        val upAction = if (activePointerCount() <= 1) {
                            MotionEvent.ACTION_UP
                        } else {
                            MotionEvent.ACTION_POINTER_UP or (idx shl MotionEvent.ACTION_POINTER_INDEX_SHIFT)
                        }
                        injectMultiTouch(upAction, eventTime)
                        slotOutX[slot] = res.outX
                        slotOutY[slot] = res.outY
                        val downAction = if (activePointerCount() <= 1) {
                            downTimeMs = eventTime
                            MotionEvent.ACTION_DOWN
                        } else {
                            MotionEvent.ACTION_POINTER_DOWN or (idx shl MotionEvent.ACTION_POINTER_INDEX_SHIFT)
                        }
                        injectMultiTouch(downAction, eventTime)
                    } else {
                        slotOutX[slot] = res.outX
                        slotOutY[slot] = res.outY
                        injectMultiTouch(MotionEvent.ACTION_MOVE, eventTime)
                    }
                }

                ACTION_UP -> {
                    if (slotDown[slot]) {
                        val res = math.onUp(slot)
                        slotOutX[slot] = res.outX
                        slotOutY[slot] = res.outY
                        val activeCount = activePointerCount()
                        val idx = pointerIndexForSlot(slot)
                        val upAction = if (activeCount <= 1) {
                            MotionEvent.ACTION_UP
                        } else {
                            MotionEvent.ACTION_POINTER_UP or (idx shl MotionEvent.ACTION_POINTER_INDEX_SHIFT)
                        }
                        injectMultiTouch(upAction, eventTime)
                        slotDown[slot] = false
                    }
                }
            }
        }
    }

    private fun hasAnyPointerDown(): Boolean = slotDown.any { it }

    private fun activePointerCount(): Int = slotDown.count { it }

    private fun pointerIndexForSlot(targetSlot: Int): Int {
        var idx = 0
        for (s in 0 until targetSlot) {
            if (slotDown[s]) idx++
        }
        return idx
    }

    private fun injectMultiTouch(action: Int, eventTime: Long) {
        val mgr = iInputManager ?: return
        val method = injectMethod ?: return

        val count = activePointerCount()
        if (count <= 0) return

        val props = Array(count) { MotionEvent.PointerProperties() }
        val coords = Array(count) { MotionEvent.PointerCoords() }
        var pIdx = 0
        for (s in 0 until 10) {
            if (!slotDown[s]) continue
            props[pIdx].id = s
            props[pIdx].toolType = MotionEvent.TOOL_TYPE_FINGER
            coords[pIdx].x = slotOutX[s]
            coords[pIdx].y = slotOutY[s]
            coords[pIdx].pressure = 1.0f
            coords[pIdx].size = 1.0f
            pIdx++
        }

        val ev = MotionEvent.obtain(
            downTimeMs,
            eventTime,
            action,
            count,
            props,
            coords,
            0,
            0,
            1.0f,
            1.0f,
            0,
            0,
            InputDevice.SOURCE_TOUCHSCREEN,
            0
        )
        try {
            method.invoke(mgr, ev, 0)
        } catch (t: Throwable) {
            Log.w(TAG, "injectInputEvent error: ${t.message}")
        } finally {
            ev.recycle()
        }
    }

    private fun mapRawToDisplay(
        rx: Float,
        ry: Float,
        maxX: Float,
        maxY: Float,
        dispW: Float,
        dispH: Float,
        rotation: Int
    ): Pair<Float, Float> {
        val nx = (rx / maxX).coerceIn(0f, 1f)
        val ny = (ry / maxY).coerceIn(0f, 1f)
        return when (rotation) {
            Surface.ROTATION_90 -> Pair(ny * dispW, (1f - nx) * dispH)
            Surface.ROTATION_180 -> Pair((1f - nx) * dispW, (1f - ny) * dispH)
            Surface.ROTATION_270 -> Pair((1f - ny) * dispW, nx * dispH)
            else -> Pair(nx * dispW, ny * dispH)
        }
    }

    private fun queryDisplayGeometry(fallbackW: Int, fallbackH: Int): Triple<Float, Float, Int> {
        try {
            val dmg = displayManagerGlobal ?: return Triple(fallbackW.toFloat(), fallbackH.toFloat(), Surface.ROTATION_0)
            val info = getDisplayInfoMethod?.invoke(dmg, 0) ?: return Triple(fallbackW.toFloat(), fallbackH.toFloat(), Surface.ROTATION_0)
            val cls = info.javaClass
            val w = cls.getField("logicalWidth").getInt(info).toFloat()
            val h = cls.getField("logicalHeight").getInt(info).toFloat()
            val rot = cls.getField("rotation").getInt(info)
            if (w > 0f && h > 0f) return Triple(w, h, rot)
        } catch (_: Throwable) {
        }
        return Triple(fallbackW.toFloat(), fallbackH.toFloat(), Surface.ROTATION_0)
    }

    private external fun nativeStartGrabbing(): Boolean
    private external fun nativeStopGrabbing()
}
