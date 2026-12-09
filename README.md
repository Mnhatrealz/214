<p align="center">
  <img src="assets/shield-xyz-logo.svg" width="110" alt="Shield XYZ Logo" />
</p>

<h1 align="center">Shield XYZ</h1>

<p align="center">
  <b>Dual-Stage Precision Sensitivity Engine · Free Fire Optimizer · Liquid Glass UI</b>
</p>

---

## Tính năng nổi bật (v2.0)

1. **Sensitivity Engine v2.0 (Kotlin + C++ NDK `/dev/input` via Shizuku)**
   - **Tách trục X / Y độc lập**: Giữ tâm ngang (`X`) ổn định, tăng độ nhạy dọc (`Y`) để kéo tâm lên đầu chính xác hơn.
   - **Đường cong 2 giai đoạn (Dual-Stage Headshot Curve)**: Nhích chậm giữ độ đầm micro-aim; vẩy nhanh kích hoạt đường cong smoothstep không khựng.
   - **Bộ lọc One-Euro thích ứng**: Triệt tiêu rung cảm ứng khi rê nhẹ, vẫn giữ ~0ms độ trễ khi flick nhanh.
   - **Edge Re-Anchor thông minh**: Tự reset điểm neo khi chạm biên màn hình, tránh kẹt góc quay như thuật toán tuyến tính cũ.
2. **Tối ưu riêng cho Free Fire / Free Fire MAX**
   - 4 Preset vũ khí tinh chỉnh sẵn: `M1887 / Shotgun`, `MP40 / UMP`, `SCAR / AK47`, `AWM / Woodpecker`.
   - Hỗ trợ `Game Mode Performance` (Android 12+) & tối ưu `pointer_speed` thông qua Shizuku.
3. **Giao diện Liquid Glass + Aim Lab**
   - Giao diện Liquid Glass tích hợp animation từ Lucian UX/UI (`#001`, `#013`, `#017`, `#039`, `#098`, `#435`).
   - Không Welcome Dialog, không quảng cáo. Có tab **Aim Lab** cho phép vuốt thử trực tiếp trên canvas để xem sự khác biệt trước khi bật dịch vụ.

---

## Tự động build APK trên GitHub Actions

Project đã cấu hình sẵn [.github/workflows/build.yml](.github/workflows/build.yml):
1. Đẩy thư mục `ShieldXYZ` lên GitHub repository của bạn.
2. Vào tab **Actions** trên GitHub → chọn workflow **Build Shield XYZ APK**.
3. Tải file cài đặt từ **Artifacts** (`ShieldXYZ-release-apk` hoặc `ShieldXYZ-debug-apk`).

## Yêu cầu khi chạy trên điện thoại
- Cài app **Shizuku** (bật qua Wireless Debugging hoặc ADB) và cấp quyền cho **Shield XYZ**.
