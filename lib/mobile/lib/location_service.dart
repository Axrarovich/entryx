import 'package:geolocator/geolocator.dart';

/// GPS lokatsiya va radius tekshiruvi.
class LocationService {
  /// Lokatsiya ruxsati va xizmatini tekshirib, joriy joylashuvni qaytaradi.
  /// Xatolik bo'lsa Exception tashlaydi (foydalanuvchiga ko'rsatish uchun).
  static Future<Position> getCurrentPosition() async {
    final serviceEnabled = await Geolocator.isLocationServiceEnabled();
    if (!serviceEnabled) {
      throw Exception('Telefonda joylashuv (GPS) o\'chirilgan. Iltimos yoqing.');
    }

    LocationPermission permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
      if (permission == LocationPermission.denied) {
        throw Exception('Joylashuvga ruxsat berilmadi.');
      }
    }

    if (permission == LocationPermission.deniedForever) {
      throw Exception('Joylashuv ruxsati butunlay rad etilgan. Sozlamalardan yoqing.');
    }

    return Geolocator.getCurrentPosition(
      locationSettings: const LocationSettings(accuracy: LocationAccuracy.high),
    );
  }

  /// Ikki nuqta orasidagi masofa (metrda).
  static double distanceMeters(double lat1, double lng1, double lat2, double lng2) {
    return Geolocator.distanceBetween(lat1, lng1, lat2, lng2);
  }
}
