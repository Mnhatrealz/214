package com.shieldxyz.touch

import android.annotation.SuppressLint
import android.content.ComponentName
import android.content.Intent
import android.content.ServiceConnection
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.core.view.WindowCompat
import com.shieldxyz.touch.engine.ShieldConfig
import com.shieldxyz.touch.service.TouchEngineService
import org.json.JSONObject
import rikka.shizuku.Shizuku

class MainActivity : ComponentActivity() {

    companion object {
        private const val REQ_SHIZUKU = 1001
        private const val PREF_NAME = "shieldxyz_prefs"
        private const val KEY_CONFIG = "config_json"
        private const val PKG_FF = "com.dts.freefireth"
        private const val PKG_FF_MAX = "com.dts.freefiremax"
    }

    private lateinit var webView: WebView
    private var engineService: ITouchEngineService? = null
    private var currentConfig = ShieldConfig()

    private val userServiceArgs by lazy {
        Shizuku.UserServiceArgs(
            ComponentName(packageName, TouchEngineService::class.java.name)
        )
            .daemon(false)
            .processNameSuffix("touch_engine")
            .debuggable(false)
            .version(1)
    }

    private val serviceConnection = object : ServiceConnection {
        override fun onServiceConnected(name: ComponentName?, service: IBinder?) {
            engineService = ITouchEngineService.Stub.asInterface(service)
            pushStatusToUi()
        }

        override fun onServiceDisconnected(name: ComponentName?) {
            engineService = null
            pushStatusToUi()
        }
    }

    private val shizukuPermissionListener =
        Shizuku.OnRequestPermissionResultListener { requestCode, grantResult ->
            if (requestCode == REQ_SHIZUKU && grantResult == PackageManager.PERMISSION_GRANTED) {
                bindShizukuServiceIfReady()
            }
            pushStatusToUi()
        }

    private val binderListener = Shizuku.OnBinderReceivedListener {
        bindShizukuServiceIfReady()
        pushStatusToUi()
    }

    private val binderDeadListener = Shizuku.OnBinderDeadListener {
        engineService = null
        pushStatusToUi()
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, true)
        applySystemBarsTheme(light = true)

        val prefs = getSharedPreferences(PREF_NAME, MODE_PRIVATE)
        currentConfig = ShieldConfig.fromJson(prefs.getString(KEY_CONFIG, null))
        val dm = resources.displayMetrics
        currentConfig = currentConfig.copy(
            screenWidth = dm.widthPixels,
            screenHeight = dm.heightPixels
        )

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#F6F8FC"))
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                allowFileAccess = true
                cacheMode = WebSettings.LOAD_DEFAULT
            }
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView?, url: String?) {
                    pushStatusToUi()
                }
            }
            addJavascriptInterface(ShieldJsBridge(), "ShieldBridge")
            loadUrl("file:///android_asset/ui/index.html")
        }
        setContentView(webView)

        Shizuku.addRequestPermissionResultListener(shizukuPermissionListener)
        Shizuku.addBinderReceivedListenerSticky(binderListener)
        Shizuku.addBinderDeadListener(binderDeadListener)
    }

    override fun onDestroy() {
        Shizuku.removeRequestPermissionResultListener(shizukuPermissionListener)
        Shizuku.removeBinderReceivedListener(binderListener)
        Shizuku.removeBinderDeadListener(binderDeadListener)
        try {
            if (engineService != null) {
                Shizuku.unbindUserService(userServiceArgs, serviceConnection, true)
            }
        } catch (_: Throwable) {
        }
        super.onDestroy()
    }

    private fun isShizukuGranted(): Boolean {
        return try {
            Shizuku.pingBinder() && Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED
        } catch (_: Throwable) {
            false
        }
    }

    private fun bindShizukuServiceIfReady() {
        if (engineService != null) return
        if (isShizukuGranted()) {
            try {
                Shizuku.bindUserService(userServiceArgs, serviceConnection)
            } catch (_: Throwable) {
            }
        }
    }

    private fun installedFreeFirePackage(): String? {
        for (pkg in listOf(PKG_FF, PKG_FF_MAX)) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    packageManager.getPackageInfo(pkg, PackageManager.PackageInfoFlags.of(0))
                } else {
                    @Suppress("DEPRECATION")
                    packageManager.getPackageInfo(pkg, 0)
                }
                return pkg
            } catch (_: PackageManager.NameNotFoundException) {
            }
        }
        return null
    }

    private fun pushStatusToUi() {
        val status = JSONObject().apply {
            put("shizukuGranted", isShizukuGranted())
            put("serviceBound", engineService != null)
            put("active", try { engineService?.isRunning() == true } catch (_: Throwable) { false })
            put("ffInstalled", installedFreeFirePackage() != null)
        }.toString()

        runOnUiThread {
            if (::webView.isInitialized) {
                webView.evaluateJavascript("window.onShieldNativeState && window.onShieldNativeState($status);", null)
            }
        }
    }

    private fun applySystemBarsTheme(light: Boolean) {
        val barColor = Color.parseColor(if (light) "#F6F8FC" else "#060913")
        window.statusBarColor = barColor
        window.navigationBarColor = barColor
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = light
            isAppearanceLightNavigationBars = light
        }
    }

    inner class ShieldJsBridge {

        @JavascriptInterface
        fun setSystemBarsLight(light: Boolean) {
            runOnUiThread {
                applySystemBarsTheme(light)
                if (::webView.isInitialized) {
                    webView.setBackgroundColor(Color.parseColor(if (light) "#F6F8FC" else "#060913"))
                }
            }
        }

        @JavascriptInterface
        fun getConfigJson(): String = currentConfig.toJson()

        @JavascriptInterface
        fun updateConfig(json: String) {
            val dm = resources.displayMetrics
            currentConfig = ShieldConfig.fromJson(json).copy(
                screenWidth = dm.widthPixels,
                screenHeight = dm.heightPixels
            )
            getSharedPreferences(PREF_NAME, MODE_PRIVATE)
                .edit()
                .putString(KEY_CONFIG, currentConfig.toJson())
                .apply()

            try {
                engineService?.updateConfig(currentConfig.toJson())
            } catch (_: Throwable) {
            }
        }

        @JavascriptInterface
        fun toggleEngine(enable: Boolean): Boolean {
            if (enable && !isShizukuGranted()) {
                requestShizukuPermission()
                return false
            }
            if (enable && engineService == null) {
                bindShizukuServiceIfReady()
                return false
            }
            return try {
                if (enable) {
                    engineService?.startEngine(currentConfig.toJson())
                } else {
                    engineService?.stopEngine()
                }
                pushStatusToUi()
                true
            } catch (_: Throwable) {
                false
            }
        }

        @JavascriptInterface
        fun requestShizukuPermission() {
            runOnUiThread {
                try {
                    if (!Shizuku.pingBinder()) {
                        pushStatusToUi()
                        return@runOnUiThread
                    }
                    if (Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED) {
                        bindShizukuServiceIfReady()
                        pushStatusToUi()
                    } else if (!Shizuku.shouldShowRequestPermissionRationale()) {
                        Shizuku.requestPermission(REQ_SHIZUKU)
                    }
                } catch (_: Throwable) {
                }
            }
        }

        @JavascriptInterface
        fun requestStatusRefresh() {
            bindShizukuServiceIfReady()
            pushStatusToUi()
        }

        @JavascriptInterface
        fun optimizeAndLaunchFreeFire(): String {
            val ffPkg = installedFreeFirePackage()
            val svc = engineService
            val optMsg = if (svc != null) {
                try {
                    svc.applyFreeFireOptimization(
                        currentConfig.perfMode,
                        currentConfig.touchBoost,
                        ffPkg ?: PKG_FF
                    )
                } catch (t: Throwable) {
                    "Lỗi tối ưu: ${t.message}"
                }
            } else {
                "Đã lưu cấu hình (cần Shizuku để bật Game Mode)"
            }

            if (ffPkg != null) {
                val launchIntent: Intent? = packageManager.getLaunchIntentForPackage(ffPkg)
                if (launchIntent != null) {
                    launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    startActivity(launchIntent)
                    return "$optMsg · Đang mở Free Fire"
                }
            }
            return "$optMsg · Chưa cài Free Fire trên máy"
        }
    }
}
