import 'dart:async';
import 'dart:convert';
import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;
import 'api_service.dart';

/// Fon rejimidagi GPS kuzatuvi — geolocator'ning o'z foreground service'i orqali.
/// Xodim "Keldi" qilganda ishga tushadi va "Ketdi" gacha davom etadi. Ilova
/// fonga o'tsa yoki ekran o'chsa ham joylashuvni serverga yuborib turadi
/// (foreground service tufayli OS ilovani o'ldirmaydi).
///
/// Muhim: qo'shimcha paket kerak emas — geolocator allaqachon o'rnatilgan,
/// shuning uchun build tez (keshdan) ishlaydi.
class LocationTracker {
  static StreamSubscription<Position>? _sub;
  static String? _employeeId;

  // Har necha soniyada joylashuv yangilanadi
  static const int _intervalSeconds = 60;

  static bool isRunning() => _sub != null;

  /// Kuzatuvni boshlaydi (yoki ishlab tursa employeeId ni yangilaydi).
  static Future<void> start(String employeeId) async {
    _employeeId = employeeId;
    if (_sub != null) return; // allaqachon ishlayapti

    // Ruxsatni tekshiramiz (foreground service bilan whileInUse yetarli)
    LocationPermission perm = await Geolocator.checkPermission();
    if (perm == LocationPermission.denied) {
      perm = await Geolocator.requestPermission();
    }
    if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) {
      return; // ruxsat yo'q — kuzatuv ishga tushmaydi
    }

    final settings = AndroidSettings(
      accuracy: LocationAccuracy.high,
      distanceFilter: 0,
      intervalDuration: const Duration(seconds: _intervalSeconds),
      // Foreground service — ilova fonda bo'lsa ham GPS uzilmaydi
      foregroundNotificationConfig: const ForegroundNotificationConfig(
        notificationTitle: 'EntryX — ish vaqti',
        notificationText: 'Joylashuvingiz kuzatilmoqda',
        enableWakeLock: true,
        setOngoing: true,
      ),
    );

    _sub = Geolocator.getPositionStream(locationSettings: settings)
        .listen((pos) => _send(pos), onError: (_) {});

    // Darrov bitta joylashuv yuboramiz (birinchi nuqta kutmasdan ko'rinsin)
    try {
      final p = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.high),
      ).timeout(const Duration(seconds: 15));
      _send(p);
    } catch (_) {}
  }

  static Future<void> _send(Position pos) async {
    final id = _employeeId;
    if (id == null || id.isEmpty) return;
    try {
      await http
          .post(
            Uri.parse('${ApiService.baseUrl}/attendance/location'),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode({
              'employeeId': id,
              'lat': pos.latitude,
              'lng': pos.longitude,
            }),
          )
          .timeout(const Duration(seconds: 12));
    } catch (_) {
      // Tarmoq xatosi — keyingi yangilanishda qayta yuboriladi
    }
  }

  /// Kuzatuvni to'xtatadi (Ketdi qilinganda).
  static Future<void> stop() async {
    await _sub?.cancel();
    _sub = null;
    _employeeId = null;
  }
}
