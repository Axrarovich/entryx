import 'dart:convert';
import 'package:http/http.dart' as http;

/// EntryX backend bilan ishlovchi API xizmati.
/// Web va mobil bir xil manzilga ulanadi.
class ApiService {
  // Telefon va kompyuter bitta Wi-Fi tarmog'ida bo'lishi kerak.
  // Bu qiymatni login ekranida ("Server IP") o'zgartirsa bo'ladi — IP o'zgarsa
  // qayta build qilish SHART EMAS. Standart qiymat kompyuterning odatiy IP'si.
  static String host = '172.20.10.2';        //IP faqat shu yerdan o'zgartiriladi
  static int port = 3000;

  static String get baseUrl => 'http://$host:$port/api';

  static Duration get _timeout => const Duration(seconds: 12);

  /// Login. Muvaffaqiyatli bo'lsa {token, role, user} qaytaradi, aks holda null.
  static Future<Map<String, dynamic>?> login(String login, String password) async {
    final res = await http
        .post(
          Uri.parse('$baseUrl/auth/login'),
          headers: {'Content-Type': 'application/json'},
          body: jsonEncode({'login': login, 'password': password}),
        )
        .timeout(_timeout);

    if (res.statusCode == 200) {
      return jsonDecode(res.body) as Map<String, dynamic>;
    }
    if (res.statusCode == 401) {
      return null;
    }
    throw Exception('Server xatosi: ${res.statusCode}');
  }

  /// Keldi (check-in) — GPS lokatsiya bilan.
  static Future<void> checkIn({
    required String employeeId,
    required double lat,
    required double lng,
    required String date,
    required String time,
  }) async {
    final res = await http
        .post(
          Uri.parse('$baseUrl/attendance/check-in'),
          headers: {'Content-Type': 'application/json'},
          body: jsonEncode({
            'employeeId': employeeId,
            'location': {'lat': lat, 'lng': lng},
            'date': date,
            'time': time,
          }),
        )
        .timeout(_timeout);
    if (res.statusCode != 200) {
      throw Exception('Keldi saqlanmadi: ${res.statusCode}');
    }
  }

  /// Ketdi (check-out).
  static Future<void> checkOut({
    required String employeeId,
    required String date,
    required String time,
  }) async {
    final res = await http
        .post(
          Uri.parse('$baseUrl/attendance/check-out'),
          headers: {'Content-Type': 'application/json'},
          body: jsonEncode({'employeeId': employeeId, 'date': date, 'time': time}),
        )
        .timeout(_timeout);
    if (res.statusCode != 200) {
      throw Exception('Ketdi saqlanmadi: ${res.statusCode}');
    }
  }

  /// FaceID: yuzni serverda tekshirib, mos kelsa Keldi/Ketdi ni yozadi.
  /// Natija: {verified: true, attendance} yoki {verified: false, reason}.
  static Future<Map<String, dynamic>> verifyFace({
    required String employeeId,
    required String type, // 'in' | 'out'
    required String photoDataUrl,
    double? lat,
    double? lng,
    required String date,
    required String time,
  }) async {
    final res = await http
        .post(
          Uri.parse('$baseUrl/attendance/verify-face'),
          headers: {'Content-Type': 'application/json'},
          body: jsonEncode({
            'employeeId': employeeId,
            'type': type,
            'photo': photoDataUrl,
            if (lat != null && lng != null) 'location': {'lat': lat, 'lng': lng},
            'date': date,
            'time': time,
          }),
        )
        .timeout(const Duration(seconds: 30)); // yuz tekshiruvi biroz vaqt oladi
    if (res.statusCode == 200) {
      return jsonDecode(res.body) as Map<String, dynamic>;
    }
    throw Exception('Yuz tekshiruvi bajarilmadi: ${res.statusCode}');
  }

  /// FaceID 3 marta xato bergach boshliqqa so'rov yuboradi.
  /// Kelgan/Ketgan vaqti so'rovda saqlanadi — boshliq tasdiqlaguncha bazaga yozilmaydi.
  static Future<void> createFaceRequest({
    required String employeeId,
    required String type,
    String? photoDataUrl,
    double? lat,
    double? lng,
    required String date,
    required String time,
  }) async {
    final res = await http
        .post(
          Uri.parse('$baseUrl/face-requests'),
          headers: {'Content-Type': 'application/json'},
          body: jsonEncode({
            'employeeId': employeeId,
            'type': type,
            if (photoDataUrl != null) 'photo': photoDataUrl,
            if (lat != null && lng != null) 'location': {'lat': lat, 'lng': lng},
            'date': date,
            'time': time,
          }),
        )
        .timeout(_timeout);
    if (res.statusCode != 200) {
      throw Exception('So\'rov yuborilmadi: ${res.statusCode}');
    }
  }

  /// Xodimning bugungi FaceID bildirishnomalari holati (pending/approved/rejected).
  static Future<List<Map<String, dynamic>>> myFaceRequests(String employeeId, String date) async {
    final res = await http
        .get(Uri.parse('$baseUrl/face-requests/mine?employeeId=$employeeId&date=$date'))
        .timeout(_timeout);
    if (res.statusCode == 200) {
      final data = jsonDecode(res.body) as Map<String, dynamic>;
      return (data['requests'] as List? ?? []).cast<Map<String, dynamic>>();
    }
    throw Exception('So\'rov holati olinmadi: ${res.statusCode}');
  }

  /// Xodimning joriy ma'lumoti + ish joyi (radius/lat/lng) ni oladi.
  /// Xodim o'chirilgan bo'lsa 404 -> null qaytadi.
  static Future<Map<String, dynamic>?> fetchEmployee(String employeeId) async {
    final res = await http
        .get(Uri.parse('$baseUrl/employee?employeeId=$employeeId'))
        .timeout(_timeout);
    if (res.statusCode == 200) {
      return jsonDecode(res.body) as Map<String, dynamic>;
    }
    if (res.statusCode == 404) {
      return null; // xodim o'chirilgan
    }
    throw Exception('Xodim ma\'lumoti olinmadi: ${res.statusCode}');
  }

  /// Berilgan sanadagi davomat (loglar) ni oladi.
  /// { checkIn, checkOut, logs:[{type,time,lat,lng}] }
  static Future<Map<String, dynamic>> attendanceForDate(String employeeId, String date) async {
    final res = await http
        .get(Uri.parse('$baseUrl/attendance?employeeId=$employeeId&date=$date'))
        .timeout(_timeout);
    if (res.statusCode == 200) {
      return jsonDecode(res.body) as Map<String, dynamic>;
    }
    throw Exception('Davomat olinmadi: ${res.statusCode}');
  }
}
