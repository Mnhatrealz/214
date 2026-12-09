package com.shieldxyz.touch;

interface ITouchEngineService {
    void startEngine(String configJson);
    void stopEngine();
    void updateConfig(String configJson);
    boolean isRunning();
    String applyFreeFireOptimization(boolean perfMode, boolean touchBoost, String targetPkg);
    void destroy();
}
