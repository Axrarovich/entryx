import 'dart:async';
import 'package:flutter/material.dart';
import 'api_service.dart';
import 'brand_logo.dart';
import 'face_check_page.dart';
import 'location_service.dart';
import 'location_tracker.dart';

class HomePage extends StatefulWidget {
  final VoidCallback onLogout;
  final Map<String, dynamic> user;
  final bool isDark;
  final ValueChanged<bool> onThemeChanged;

  const HomePage({
    super.key,
    required this.onLogout,
    required this.user,
    required this.isDark,
    required this.onThemeChanged,
  });

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  DateTime selectedDate = DateTime.now();

  // Serverdan kelgan kunlik loglar: [{type:'in'/'out', time:'08:15'}]
  List<Map<String, dynamic>> _dailyLogs = [];

  // Radius / lokatsiya holati
  bool _checkingLocation = false;
  bool? _insideRadius; // null = hali tekshirilmagan
  double? _distance; // metrda
  String? _locationError;

  // Amal bajarilyaptimi (tugmani bloklash uchun)
  bool _busy = false;

  // Ish joyi ma'lumoti — davriy ravishda serverdan yangilanadi (radius o'zgarsa ham)
  Map<String, dynamic>? _workplace;
  Timer? _syncTimer;
  bool _loggingOut = false;

  String get _employeeId => widget.user['id']?.toString() ?? '';
  String get _firstName => widget.user['firstName']?.toString() ?? 'Xodim';

  bool get isToday {
    final now = DateTime.now();
    return selectedDate.year == now.year &&
        selectedDate.month == now.month &&
        selectedDate.day == now.day;
  }

  // Hozir ichkarida (kirgan, hali chiqmagan)?
  bool get _checkedIn => _dailyLogs.isNotEmpty && _dailyLogs.last['type'] == 'in';

  String get _entryTime {
    final ins = _dailyLogs.where((l) => l['type'] == 'in').toList();
    return ins.isNotEmpty ? ins.last['time'] : '--:--';
  }

  String get _exitTime {
    if (_checkedIn) return '--:--';
    final outs = _dailyLogs.where((l) => l['type'] == 'out').toList();
    return outs.isNotEmpty ? outs.last['time'] : '--:--';
  }

  @override
  void initState() {
    super.initState();
    // Boshlang'ich ish joyi login javobidan
    _workplace = widget.user['workplace'] is Map
        ? Map<String, dynamic>.from(widget.user['workplace'] as Map)
        : null;
    _loadDay().then((_) {
      if (mounted) _reconcileTracking();
    });
    _checkLocation();
    // Har 8 soniyada serverdan yangilanishlarni (ish joyi/radius/status/davomat) tortamiz
    _syncTimer = Timer.periodic(const Duration(seconds: 8), (_) => _syncFromServer());
  }

  // Kuzatuv holatini davomat holatiga moslashtiradi:
  // ishda (checked-in) bo'lsa kuzatuv yurishi, aks holda to'xtashi kerak.
  Future<void> _reconcileTracking() async {
    if (!isToday) return;
    final running = await LocationTracker.isRunning();
    if (_checkedIn && !running) {
      await LocationTracker.start(_employeeId);
    } else if (!_checkedIn && running) {
      await LocationTracker.stop();
    }
  }

  @override
  void dispose() {
    _syncTimer?.cancel();
    super.dispose();
  }

  // Serverdan xodim ma'lumoti + ish joyini yangilaydi.
  // Xodim o'chirilgan/faolsizlantirilgan bo'lsa — chiqarib yuboradi.
  Future<void> _syncFromServer() async {
    if (!mounted || _loggingOut || _busy) return;
    try {
      final emp = await ApiService.fetchEmployee(_employeeId);

      // Xodim o'chirilgan
      if (emp == null) {
        _forceLogout('Hisobingiz o\'chirildi.');
        return;
      }
      // Faol emas qilingan
      if (emp['status'] == 'inactive') {
        _forceLogout('Hisobingiz faol emas holatiga o\'tkazilgan.');
        return;
      }

      final newWp = emp['workplace'] is Map
          ? Map<String, dynamic>.from(emp['workplace'] as Map)
          : null;

      final wpChanged = _workplace.toString() != newWp.toString();
      if (wpChanged && mounted) {
        setState(() => _workplace = newWp);
        _checkLocation(); // radius o'zgargan bo'lishi mumkin — qayta tekshiramiz
      }

      // Bugungi davomatni ham yangilaymiz (boshqa qurilmadan o'zgargan bo'lsa)
      if (isToday) await _loadDay();
      await _reconcileTracking();
    } catch (_) {
      // Tarmoq xatosi — jim o'tkazamiz, keyingi urinishda qayta ulanadi
    }
  }

  void _forceLogout(String message) {
    if (_loggingOut) return;
    _loggingOut = true;
    _syncTimer?.cancel();
    LocationTracker.stop(); // xodim o'chirilgan/faolsiz — kuzatuvni to'xtatamiz
    _snack(message, isError: true);
    Future.delayed(const Duration(milliseconds: 1200), () {
      if (mounted) widget.onLogout();
    });
  }

  String _dateKey(DateTime d) =>
      "${d.year}-${_two(d.month)}-${_two(d.day)}";
  String _two(int v) => v.toString().padLeft(2, '0');
  String _nowTime() {
    final n = DateTime.now();
    return "${_two(n.hour)}:${_two(n.minute)}";
  }

  // Tanlangan kun davomatini serverdan yuklash
  Future<void> _loadDay() async {
    try {
      final data = await ApiService.attendanceForDate(_employeeId, _dateKey(selectedDate));
      final logs = (data['logs'] as List? ?? [])
          .map((l) => {'type': l['type'], 'time': l['time']})
          .cast<Map<String, dynamic>>()
          .toList();
      logs.sort((a, b) => (a['time'] as String).compareTo(b['time'] as String));
      if (!mounted) return;
      setState(() => _dailyLogs = logs);
    } catch (_) {
      if (!mounted) return;
      setState(() => _dailyLogs = []);
    }
  }

  // GPS orqali radius ichida/tashqarida ekanini tekshirish
  Future<void> _checkLocation() async {
    final wp = _workplace;
    if (wp == null) {
      setState(() {
        _locationError = 'Sizga ish joyi biriktirilmagan.';
        _insideRadius = false;
      });
      return;
    }

    setState(() {
      _checkingLocation = true;
      _locationError = null;
    });

    try {
      final pos = await LocationService.getCurrentPosition();
      final dist = LocationService.distanceMeters(
        pos.latitude,
        pos.longitude,
        (wp['lat'] as num).toDouble(),
        (wp['lng'] as num).toDouble(),
      );
      if (!mounted) return;
      setState(() {
        _distance = dist;
        _insideRadius = dist <= (wp['radius'] as num).toDouble();
        _checkingLocation = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _checkingLocation = false;
        _insideRadius = false;
        _locationError = e.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  Future<void> _doCheckIn() async {
    final wp = _workplace;
    if (wp == null) return;
    setState(() => _busy = true);
    try {
      // 1) GPS: "qayerda"ni tasdiqlaymiz (aldashning oldini olish)
      final pos = await LocationService.getCurrentPosition();
      final dist = LocationService.distanceMeters(
        pos.latitude, pos.longitude,
        (wp['lat'] as num).toDouble(), (wp['lng'] as num).toDouble(),
      );
      if (dist > (wp['radius'] as num).toDouble()) {
        setState(() {
          _busy = false;
          _insideRadius = false;
          _distance = dist;
        });
        _snack('Siz ish joyi radiusidan tashqaridasiz.', isError: true);
        return;
      }

      if (!mounted) return;
      setState(() {
        _insideRadius = true;
        _distance = dist;
      });

      // 2) FaceID: "kim"ligini tasdiqlaymiz — yuz mos kelsa server Keldi ni yozadi
      final verified = await _runFaceCheck(
        type: 'in',
        lat: pos.latitude,
        lng: pos.longitude,
      );

      if (verified) {
        // Fon rejimida GPS kuzatuvini boshlaymiz (Ketdi gacha davom etadi)
        await LocationTracker.start(_employeeId);
        await _loadDay();
        _snack('Keldi belgilandi ✓');
      }
      if (!mounted) return;
      setState(() => _busy = false);
    } catch (e) {
      if (!mounted) return;
      setState(() => _busy = false);
      _snack(e.toString().replaceFirst('Exception: ', ''), isError: true);
    }
  }

  Future<void> _doCheckOut() async {
    setState(() => _busy = true);
    try {
      // FaceID: yuz mos kelsa server Ketdi ni yozadi
      final verified = await _runFaceCheck(type: 'out');

      if (verified) {
        // Fon GPS kuzatuvini to'xtatamiz
        await LocationTracker.stop();
        await _loadDay();
        _snack('Ketdi belgilandi ✓');
      }
      if (!mounted) return;
      setState(() => _busy = false);
    } catch (e) {
      if (!mounted) return;
      setState(() => _busy = false);
      _snack(e.toString().replaceFirst('Exception: ', ''), isError: true);
    }
  }

  /// Yuz tekshiruvi sahifasini ochadi. Yuz tasdiqlansa server davomatni
  /// yozadi va true qaytadi. 3 marta xato bo'lsa boshliqqa so'rov yuboriladi
  /// (Kelgan/Ketgan vaqti so'rovda saqlanadi) va false qaytadi.
  Future<bool> _runFaceCheck({required String type, double? lat, double? lng}) async {
    if (!mounted) return false;
    final result = await Navigator.of(context).push<FaceCheckResult>(
      MaterialPageRoute(
        builder: (_) => FaceCheckPage(
          employeeId: _employeeId,
          type: type,
          lat: lat,
          lng: lng,
          date: _dateKey(DateTime.now()),
          time: _nowTime(),
        ),
        fullscreenDialog: true,
      ),
    );

    if (result == null || result.outcome == FaceCheckOutcome.cancelled) {
      if (result?.message != null) _snack(result!.message!, isError: true);
      return false;
    }
    if (result.outcome == FaceCheckOutcome.requested) {
      await _loadDay();
      _snack(result.message ?? 'So\'rov yuborildi.', isError: true);
      return false;
    }
    return true; // verified — davomat allaqachon serverda yozildi
  }

  void _snack(String msg, {bool isError = false}) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(msg),
        backgroundColor: isError ? Colors.redAccent : Colors.green,
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  String _calculateTotalWorkTime() {
    if (_dailyLogs.isEmpty) return '00:00';
    final sorted = List<Map<String, dynamic>>.from(_dailyLogs)
      ..sort((a, b) => (a['time'] as String).compareTo(b['time'] as String));

    Duration total = Duration.zero;
    DateTime? entry;
    for (var log in sorted) {
      final parts = (log['time'] as String).split(':');
      final t = DateTime(selectedDate.year, selectedDate.month, selectedDate.day,
          int.parse(parts[0]), int.parse(parts[1]));
      if (log['type'] == 'in') {
        entry = t;
      } else if (log['type'] == 'out' && entry != null) {
        total += t.difference(entry);
        entry = null;
      }
    }
    final h = total.inHours;
    final m = total.inMinutes.remainder(60);
    return "${_two(h)}:${_two(m)}";
  }

  Future<void> _selectDate(BuildContext context) async {
    final picked = await showDatePicker(
      context: context,
      initialDate: selectedDate,
      firstDate: DateTime(2000),
      lastDate: DateTime.now(),
    );
    if (picked != null && picked != selectedDate) {
      setState(() => selectedDate = picked);
      await _loadDay();
    }
  }

  void _showHistory() {
    final dark = widget.isDark;
    final sheetBg = dark ? const Color(0xFF1E293B) : Colors.white;
    final titleColor = dark ? Colors.white : Colors.black87;
    final itemBg = dark ? const Color(0xFF0F172A) : Colors.grey[50];
    final itemBorder = dark ? Colors.white10 : Colors.grey[200]!;

    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (context) => DraggableScrollableSheet(
        initialChildSize: 0.4,
        minChildSize: 0.2,
        maxChildSize: 0.75,
        expand: false,
        builder: (_, scrollController) => Container(
          decoration: BoxDecoration(
            color: sheetBg,
            borderRadius: const BorderRadius.vertical(top: Radius.circular(25)),
          ),
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'Kunlik tarix (${_formatDate(selectedDate)})',
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: titleColor),
                  ),
                  IconButton(
                    onPressed: () => Navigator.pop(context),
                    icon: Icon(Icons.close, color: titleColor),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              if (_dailyLogs.isEmpty)
                const Center(
                  child: Padding(
                    padding: EdgeInsets.symmetric(vertical: 30),
                    child: Text("Hozircha ma'lumotlar yo'q", style: TextStyle(color: Colors.grey)),
                  ),
                )
              else
                Expanded(
                  child: ListView.builder(
                    controller: scrollController,
                    itemCount: _dailyLogs.length,
                    itemBuilder: (context, index) {
                      final log = _dailyLogs[index];
                      final isEntry = log['type'] == 'in';
                      return Container(
                        margin: const EdgeInsets.only(bottom: 12),
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: itemBg,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: itemBorder),
                        ),
                        child: Row(
                          children: [
                            Container(
                              padding: const EdgeInsets.all(8),
                              decoration: BoxDecoration(
                                color: (isEntry ? Colors.green : Colors.redAccent).withOpacity(0.1),
                                shape: BoxShape.circle,
                              ),
                              child: Icon(
                                isEntry ? Icons.login_rounded : Icons.logout_rounded,
                                color: isEntry ? Colors.green : Colors.redAccent,
                                size: 20,
                              ),
                            ),
                            const SizedBox(width: 12),
                            Text(
                              isEntry ? 'Kirish' : 'Chiqish',
                              style: TextStyle(fontWeight: FontWeight.w600, fontSize: 16, color: titleColor),
                            ),
                            const Spacer(),
                            Text(
                              log['time'],
                              style: TextStyle(
                                  fontWeight: FontWeight.bold, fontSize: 16, color: dark ? const Color(0xFF94A3B8) : Colors.blueGrey),
                            ),
                          ],
                        ),
                      );
                    },
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  String _formatDate(DateTime date) =>
      "${_two(date.day)}.${_two(date.month)}.${date.year}";

  // Menyudagi Yorug'/Tun tugmasi
  Widget _themeButton(BuildContext context, {required bool dark, required String label, required IconData icon}) {
    final active = widget.isDark == dark;
    const blue = Color(0xFF2563EB);
    return InkWell(
      onTap: () {
        widget.onThemeChanged(dark);
        Navigator.pop(context);
      },
      borderRadius: BorderRadius.circular(10),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 8),
        decoration: BoxDecoration(
          color: active ? blue.withOpacity(0.12) : Colors.transparent,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: active ? blue : Colors.grey.withOpacity(0.35)),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 16, color: active ? blue : Colors.grey),
            const SizedBox(width: 6),
            Text(label,
                style: TextStyle(
                    fontSize: 13, fontWeight: FontWeight.w600, color: active ? blue : Colors.grey)),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final firstLetter = _firstName.isNotEmpty ? _firstName[0].toUpperCase() : 'X';
    final dark = widget.isDark;
    final textColor = dark ? Colors.white : Colors.black87;
    final cardBg = dark ? const Color(0xFF1E293B) : Colors.white;
    final chipBorder = dark ? Colors.white24 : Colors.grey.withOpacity(0.2);

    return Scaffold(
      appBar: AppBar(
        title: Row(
          children: [
            const BrandLogo(size: 32),
            const SizedBox(width: 8),
            const Text('EntryX', style: TextStyle(fontWeight: FontWeight.bold)),
          ],
        ),
        centerTitle: false,
        backgroundColor: Theme.of(context).scaffoldBackgroundColor,
        surfaceTintColor: Colors.transparent,
        elevation: 3,
        shadowColor: Colors.black.withOpacity(0.4),
        shape: Border(bottom: BorderSide(color: Colors.grey.withOpacity(0.2), width: 1)),
        actions: [
          PopupMenuButton<int>(
            offset: const Offset(0, 50),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
            onSelected: (value) {
              if (value == 1) widget.onLogout();
            },
            itemBuilder: (context) => [
              // Profil egasining ismi (web'dagi kabi)
              PopupMenuItem(
                enabled: false,
                child: Row(
                  children: [
                    CircleAvatar(
                      radius: 18,
                      backgroundColor: const Color(0xFF333333),
                      child: Text(firstLetter,
                          style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
                    ),
                    const SizedBox(width: 10),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(_firstName,
                            style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15, color: textColor)),
                        Text('Xodim', style: TextStyle(fontSize: 12, color: Colors.grey[500])),
                      ],
                    ),
                  ],
                ),
              ),
              const PopupMenuDivider(),
              // Theme mode: Yorug' / Tun
              PopupMenuItem(
                enabled: false,
                child: Row(
                  children: [
                    Expanded(child: _themeButton(context, dark: false, label: 'Yorug\'', icon: Icons.light_mode)),
                    const SizedBox(width: 8),
                    Expanded(child: _themeButton(context, dark: true, label: 'Tun', icon: Icons.dark_mode)),
                  ],
                ),
              ),
              const PopupMenuDivider(),
              PopupMenuItem(
                value: 1,
                child: Row(
                  children: const [
                    Icon(Icons.logout, color: Colors.redAccent),
                    SizedBox(width: 8),
                    Text('Chiqish'),
                  ],
                ),
              ),
            ],
            child: Padding(
              padding: const EdgeInsets.only(right: 16.0),
              child: CircleAvatar(
                radius: 18,
                backgroundColor: const Color(0xFF333333),
                child: Text(firstLetter,
                    style: const TextStyle(
                        color: Colors.white, fontWeight: FontWeight.bold, fontSize: 16)),
              ),
            ),
          ),
        ],
      ),
      body: Column(
        children: [
          const SizedBox(height: 20),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text('$_firstName !',
                    style: TextStyle(
                        fontSize: 22, fontWeight: FontWeight.bold, color: textColor)),
                GestureDetector(
                  onTap: () => _selectDate(context),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                    decoration: BoxDecoration(
                      color: cardBg,
                      borderRadius: BorderRadius.circular(10),
                      boxShadow: [
                        BoxShadow(color: Colors.black.withOpacity(0.05), blurRadius: 10, offset: const Offset(0, 2)),
                      ],
                      border: Border.all(color: chipBorder),
                    ),
                    child: Row(
                      children: [
                        const Icon(Icons.calendar_today_rounded, size: 18, color: Colors.blue),
                        const SizedBox(width: 8),
                        Text(_formatDate(selectedDate),
                            style: TextStyle(fontWeight: FontWeight.bold, color: textColor)),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: Column(
              children: [
                Row(
                  children: [
                    Expanded(
                      child: _StatusCard(
                        label: 'Kelgan vaqti',
                        time: _entryTime,
                        icon: Icons.login_rounded,
                        color: Colors.green,
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: _StatusCard(
                        label: 'Ketgan vaqti',
                        time: _exitTime,
                        icon: Icons.logout_rounded,
                        color: Colors.redAccent,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                GestureDetector(
                  onTap: _showHistory,
                  child: Container(
                    padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 20),
                    decoration: BoxDecoration(
                      color: Colors.blue.withOpacity(0.05),
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: Colors.blue.withOpacity(0.2)),
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Row(
                          children: [
                            const Icon(Icons.timer_outlined, color: Colors.blue, size: 24),
                            const SizedBox(width: 12),
                            Text('Jami ish soati',
                                style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: textColor)),
                          ],
                        ),
                        Text(_calculateTotalWorkTime(),
                            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Colors.blue)),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
          const Spacer(),

          // Bugungi kun uchun radius holati va tugmalar
          if (isToday) _buildTodayControls() else _buildHistoryNote(),

          const SizedBox(height: 40),
        ],
      ),
    );
  }

  Widget _buildHistoryNote() {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 40),
      child: Text(
        'O\'tgan kun ma\'lumotlari (faqat ko\'rish uchun)',
        textAlign: TextAlign.center,
        style: TextStyle(color: Colors.grey[500], fontSize: 13),
      ),
    );
  }

  Widget _buildTodayControls() {
    // Lokatsiya holati bloki.
    // Radius ICHIDA bo'lganda banner ko'rsatilmaydi (faqat Keldi/Ketdi tugmasi).
    // Banner faqat: tekshirilayotganda, xatoda yoki radius TASHQARISIDA chiqadi.
    Widget? statusBanner;
    if (_checkingLocation) {
      statusBanner = _banner(
        icon: Icons.my_location,
        color: Colors.blue,
        text: 'Joylashuv aniqlanmoqda...',
      );
    } else if (_locationError != null) {
      statusBanner = _banner(
        icon: Icons.location_off,
        color: Colors.redAccent,
        text: _locationError!,
        onRetry: _checkLocation,
      );
    } else if (_insideRadius == true) {
      // Ish joyi ichidasiz — banner yashirin, faqat tugma ko'rinadi
      statusBanner = null;
    } else {
      statusBanner = _banner(
        icon: Icons.location_searching,
        color: Colors.orange,
        text: _distance != null
            ? 'Ish joyidan tashqaridasiz (${_distance!.round()} m).'
            : 'Ish joyidan tashqaridasiz.',
        onRetry: _checkLocation,
      );
    }

    final showCheckIn = _insideRadius == true && !_checkedIn;
    final showCheckOut = _insideRadius == true && _checkedIn;

    return Column(
      children: [
        if (statusBanner != null) ...[
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: statusBanner,
          ),
          const SizedBox(height: 16),
        ],
        if (showCheckIn)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 40),
            child: SizedBox(
              width: double.infinity,
              height: 52,
              child: ElevatedButton.icon(
                onPressed: _busy ? null : _doCheckIn,
                icon: _busy
                    ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
                    : const Icon(Icons.login),
                label: const Text('Keldi', style: TextStyle(fontSize: 18)),
                style: ElevatedButton.styleFrom(
                  backgroundColor: Colors.green,
                  foregroundColor: Colors.white,
                  elevation: 2,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                ),
              ),
            ),
          ),
        if (showCheckOut)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 40),
            child: SizedBox(
              width: double.infinity,
              height: 52,
              child: ElevatedButton.icon(
                onPressed: _busy ? null : _doCheckOut,
                icon: _busy
                    ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
                    : const Icon(Icons.logout),
                label: const Text('Ketdi', style: TextStyle(fontSize: 18)),
                style: ElevatedButton.styleFrom(
                  backgroundColor: Colors.redAccent,
                  foregroundColor: Colors.white,
                  elevation: 2,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                ),
              ),
            ),
          ),
      ],
    );
  }

  Widget _banner({
    required IconData icon,
    required Color color,
    required String text,
    VoidCallback? onRetry,
  }) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: color.withOpacity(0.08),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: color.withOpacity(0.3)),
      ),
      child: Row(
        children: [
          Icon(icon, color: color, size: 22),
          const SizedBox(width: 10),
          Expanded(
            child: Text(text, style: TextStyle(color: color, fontWeight: FontWeight.w600, fontSize: 13.5)),
          ),
          if (onRetry != null)
            GestureDetector(
              onTap: onRetry,
              child: Icon(Icons.refresh, color: color, size: 22),
            ),
        ],
      ),
    );
  }
}

class _StatusCard extends StatelessWidget {
  final String label;
  final String time;
  final IconData icon;
  final Color color;

  const _StatusCard({
    required this.label,
    required this.time,
    required this.icon,
    required this.color,
  });

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final cardBg = dark ? const Color(0xFF1E293B) : Colors.white;
    final timeColor = dark ? Colors.white : Colors.black87;

    return Container(
      padding: const EdgeInsets.symmetric(vertical: 20, horizontal: 10),
      decoration: BoxDecoration(
        color: cardBg,
        borderRadius: BorderRadius.circular(16),
        boxShadow: [
          BoxShadow(color: Colors.black.withOpacity(dark ? 0.2 : 0.06), blurRadius: 12, offset: const Offset(0, 4)),
        ],
        border: Border.all(color: dark ? Colors.white10 : Colors.grey.withOpacity(0.1)),
      ),
      child: Column(
        children: [
          Icon(icon, color: color, size: 30),
          const SizedBox(height: 10),
          Text(label, style: TextStyle(fontSize: 13, color: dark ? const Color(0xFF94A3B8) : Colors.grey[600], fontWeight: FontWeight.w500)),
          const SizedBox(height: 6),
          Text(time, style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold, letterSpacing: 1, color: timeColor)),
        ],
      ),
    );
  }
}
