import 'package:flutter/material.dart';
import 'home_page.dart';
import 'login_page.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const EntryXApp());
}

class EntryXApp extends StatefulWidget {
  const EntryXApp({super.key});

  @override
  State<EntryXApp> createState() => _EntryXAppState();
}

class _EntryXAppState extends State<EntryXApp> {
  bool _isLoggedIn = false;
  Map<String, dynamic>? _user;
  ThemeMode _themeMode = ThemeMode.light;

  void _login(Map<String, dynamic> user) {
    setState(() {
      _isLoggedIn = true;
      _user = user;
    });
  }

  void _logout() {
    setState(() {
      _isLoggedIn = false;
      _user = null;
    });
  }

  void _setDark(bool dark) {
    setState(() => _themeMode = dark ? ThemeMode.dark : ThemeMode.light);
  }

  ThemeData _lightTheme() {
    return ThemeData(
      brightness: Brightness.light,
      colorScheme: ColorScheme.fromSeed(seedColor: Colors.blue),
      scaffoldBackgroundColor: const Color(0xFFF8FAFC),
      useMaterial3: true,
    );
  }

  ThemeData _darkTheme() {
    return ThemeData(
      brightness: Brightness.dark,
      colorScheme: ColorScheme.fromSeed(seedColor: Colors.blue, brightness: Brightness.dark),
      scaffoldBackgroundColor: const Color(0xFF0F172A),
      cardColor: const Color(0xFF1E293B),
      useMaterial3: true,
    );
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'EntryX',
      debugShowCheckedModeBanner: false,
      theme: _lightTheme(),
      darkTheme: _darkTheme(),
      themeMode: _themeMode,
      home: _isLoggedIn && _user != null
          ? HomePage(
              onLogout: _logout,
              user: _user!,
              isDark: _themeMode == ThemeMode.dark,
              onThemeChanged: _setDark,
            )
          : LoginPage(onLogin: _login),
    );
  }
}
