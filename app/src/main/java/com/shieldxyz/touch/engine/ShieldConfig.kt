package com.shieldxyz.touch.engine

import org.json.JSONObject

data class ShieldConfig(
    val active: Boolean = false,
    val preset: String = "shotgun",
    val sensX: Float = 2.4f,
    val sensY: Float = 4.8f,
    val flickBoost: Float = 2.6f,
    val smooth: Int = 35,
    val oneEuro: Boolean = true,
    val edgeReanchor: Boolean = true,
    val headshotCurve: Boolean = true,
    val aimSafe: Boolean = true,
    val aimSafeLevel: Int = 22,
    val autoDetectFF: Boolean = true,
    val perfMode: Boolean = true,
    val touchBoost: Boolean = true,
    val screenWidth: Int = 1080,
    val screenHeight: Int = 2400
) {
    fun toJson(): String = JSONObject().apply {
        put("active", active)
        put("preset", preset)
        put("sensX", sensX.toDouble())
        put("sensY", sensY.toDouble())
        put("flickBoost", flickBoost.toDouble())
        put("smooth", smooth)
        put("oneEuro", oneEuro)
        put("edgeReanchor", edgeReanchor)
        put("headshotCurve", headshotCurve)
        put("aimSafe", aimSafe)
        put("aimSafeLevel", aimSafeLevel)
        put("autoDetectFF", autoDetectFF)
        put("perfMode", perfMode)
        put("touchBoost", touchBoost)
        put("screenWidth", screenWidth)
        put("screenHeight", screenHeight)
    }.toString()

    companion object {
        fun fromJson(json: String?): ShieldConfig {
            if (json.isNullOrBlank()) return ShieldConfig()
            return try {
                val obj = JSONObject(json)
                ShieldConfig(
                    active = obj.optBoolean("active", false),
                    preset = obj.optString("preset", "shotgun"),
                    sensX = obj.optDouble("sensX", 2.4).toFloat().coerceIn(0.5f, 35.0f),
                    sensY = obj.optDouble("sensY", 4.8).toFloat().coerceIn(0.5f, 45.0f),
                    flickBoost = obj.optDouble("flickBoost", 2.6).toFloat().coerceIn(1.0f, 4.0f),
                    smooth = obj.optInt("smooth", 35).coerceIn(0, 100),
                    oneEuro = obj.optBoolean("oneEuro", true),
                    edgeReanchor = obj.optBoolean("edgeReanchor", true),
                    headshotCurve = obj.optBoolean("headshotCurve", true),
                    aimSafe = obj.optBoolean("aimSafe", true),
                    aimSafeLevel = obj.optInt("aimSafeLevel", 22).coerceIn(0, 35),
                    autoDetectFF = obj.optBoolean("autoDetectFF", true),
                    perfMode = obj.optBoolean("perfMode", true),
                    touchBoost = obj.optBoolean("touchBoost", true),
                    screenWidth = obj.optInt("screenWidth", 1080).coerceAtLeast(320),
                    screenHeight = obj.optInt("screenHeight", 2400).coerceAtLeast(320)
                )
            } catch (_: Throwable) {
                ShieldConfig()
            }
        }
    }
}
