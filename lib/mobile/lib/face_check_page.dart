import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:camera/camera.dart';
import 'package:flutter/foundation.dart' show compute;
import 'package:flutter/material.dart';
import 'package:google_mlkit_face_detection/google_mlkit_face_detection.dart';
import 'package:image/image.dart' as img;

import 'api_service.dart';

/// Rasmni serverga yuborishdan oldin tayyorlaydi (alohida isolate'da):
/// EXIF burilishini to'g'rilaydi (aks holda server yuzni yon o'girilgan
/// holda ko'radi va topa olmaydi) va 640px gacha kichraytiradi (tezlik).
Uint8List _normalizePhoto(Uint8List bytes) {
  var decoded = img.decodeImage(bytes);
  if (decoded == null) return bytes;
  decoded = img.bakeOrientation(decoded);
  if (decoded.width > 640) {
    decoded = img.copyResize(decoded, width: 640);
  }
  return Uint8List.fromList(img.encodeJpg(decoded, quality: 85));
}

/// FaceID sahifasining yakuniy natijasi.
enum FaceCheckOutcome {
  verified, // yuz tasdiqlandi — davomat yozildi
  requested, // 3 marta xato — boshliqqa so'rov yuborildi
  cancelled, // xodim bekor qildi
}

class FaceCheckResult {
  final FaceCheckOutcome outcome;
  final String? message;
  const FaceCheckResult(this.outcome, [this.message]);
}

/// Yuz tekshiruvi sahifasi — FaceID turniketi kabi ishlaydi:
/// 1) Old kamera ochiladi, yuz qidiriladi.
/// 2) Jonlilik (liveness): xodimdan ko'zini yumib-ochish so'raladi
///    (rasm ko'rsatib aldashning oldini olish uchun).
/// 3) Rasm olinadi va serverda profil rasmi bilan solishtiriladi.
/// 4) Mos kelsa Keldi/Ketdi yoziladi. 3 marta mos kelmasa boshliqqa
///    so'rov yuboriladi (vaqt so'rovda saqlanadi, bazaga yozilmaydi).
class FaceCheckPage extends StatefulWidget {
  final String employeeId;
  final String type; // 'in' | 'out'
  final double? lat;
  final double? lng;
  final String date; // YYYY-MM-DD
  final String time; // HH:MM

  const FaceCheckPage({
    super.key,
    required this.employeeId,
    required this.type,
    this.lat,
    this.lng,
    required this.date,
    required this.time,
  });

  @override
  State<FaceCheckPage> createState() => _FaceCheckPageState();
}

enum _Step { initializing, searching, blink, capturing, verifying, failed, sendingRequest }

class _FaceCheckPageState extends State<FaceCheckPage> {
  static const int maxAttempts = 3;

  // Jonlilik (ko'z yumib-ochish) tekshiruvi — VAQTINCHA O'CHIRILGAN.
  // Qayta yoqish uchun true qiling: yuz topilgach ko'z yumib-ochish so'raladi.
  static const bool livenessEnabled = true;

  CameraController? _camera;
  FaceDetector? _detector;
  bool _processingFrame = false;
  bool _streamStopped = false;

  _Step _step = _Step.initializing;
  String? _error;
  int _attempts = 0;
  String? _lastPhoto; // oxirgi urinish rasmi (so'rov bilan yuboriladi)

  // Liveness holati: avval ko'z yumilishini, keyin ochilishini kutamiz
  bool _sawClosedEyes = false;
  int _faceStableFrames = 0;

  @override
  void initState() {
    super.initState();
    _init();
  }

  Future<void> _init() async {
    try {
      final cameras = await availableCameras();
      final front = cameras.firstWhere(
        (c) => c.lensDirection == CameraLensDirection.front,
        orElse: () => cameras.first,
      );

      final controller = CameraController(
        front,
        ResolutionPreset.medium,
        enableAudio: false,
        imageFormatGroup:
            Platform.isAndroid ? ImageFormatGroup.nv21 : ImageFormatGroup.bgra8888,
      );
      await controller.initialize();

      _detector = FaceDetector(
        options: FaceDetectorOptions(
          enableClassification: true, // ko'z ochiq/yopiq ehtimoli uchun
          performanceMode: FaceDetectorMode.fast,
        ),
      );

      if (!mounted) {
        controller.dispose();
        return;
      }
      _camera = controller;
      setState(() => _step = _Step.searching);
      await _startStream();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _step = _Step.failed;
        _error = 'Kamerani ochib bo\'lmadi. Kamera ruxsatini tekshiring.';
      });
    }
  }

  Future<void> _startStream() async {
    final camera = _camera;
    if (camera == null || camera.value.isStreamingImages) return;
    _streamStopped = false;
    _sawClosedEyes = false;
    _faceStableFrames = 0;
    await camera.startImageStream(_onFrame);
  }

  Future<void> _stopStream() async {
    final camera = _camera;
    _streamStopped = true;
    if (camera != null && camera.value.isStreamingImages) {
      await camera.stopImageStream();
    }
  }

  Future<void> _onFrame(CameraImage image) async {
    if (_processingFrame || _streamStopped || !mounted) return;
    if (_step != _Step.searching && _step != _Step.blink) return;
    _processingFrame = true;

    try {
      final inputImage = _toInputImage(image);
      if (inputImage == null) return;

      final faces = await _detector!.processImage(inputImage);
      if (!mounted || _streamStopped) return;

      if (faces.isEmpty) {
        _faceStableFrames = 0;
        if (_step == _Step.blink) {
          // Yuz yo'qoldi — livenessni boshidan boshlaymiz
          setState(() {
            _step = _Step.searching;
            _sawClosedEyes = false;
          });
        }
        return;
      }

      final face = faces.first;

      // Yuz kadrga yetarli kattalikda kirganini tekshiramiz
      final minSide = image.width < image.height ? image.width : image.height;
      if (face.boundingBox.width < minSide * 0.3) {
        _faceStableFrames = 0;
        return; // juda uzoq — yaqinroq kelishini kutamiz
      }

      if (_step == _Step.searching) {
        _faceStableFrames += 1;
        if (_faceStableFrames >= 3) {
          if (livenessEnabled) {
            setState(() => _step = _Step.blink);
          } else {
            // Liveness o'chirilgan — yuz barqaror topilishi bilan rasm olamiz
            await _captureAndVerify();
          }
        }
        return;
      }

      // Liveness: ko'z yumib-ochishni kuzatamiz
      final left = face.leftEyeOpenProbability;
      final right = face.rightEyeOpenProbability;
      if (left == null || right == null) return;

      if (!_sawClosedEyes) {
        if (left < 0.25 && right < 0.25) {
          _sawClosedEyes = true;
          if (mounted) setState(() {}); // ko'rsatkich yangilanadi
        }
      } else if (left > 0.7 && right > 0.7) {
        // Yumib ochdi — jonlilik tasdiqlandi, rasm olamiz
        await _captureAndVerify();
      }
    } catch (_) {
      // Kadr xatosi — keyingi kadrda davom etamiz
    } finally {
      _processingFrame = false;
    }
  }

  InputImage? _toInputImage(CameraImage image) {
    final camera = _camera;
    if (camera == null) return null;

    final rotation = InputImageRotationValue.fromRawValue(
          camera.description.sensorOrientation,
        ) ??
        InputImageRotation.rotation0deg;

    final format = Platform.isAndroid ? InputImageFormat.nv21 : InputImageFormat.bgra8888;

    // nv21 (Android) va bgra8888 (iOS) bitta tekislikda keladi
    final plane = image.planes.first;
    return InputImage.fromBytes(
      bytes: plane.bytes,
      metadata: InputImageMetadata(
        size: Size(image.width.toDouble(), image.height.toDouble()),
        rotation: rotation,
        format: format,
        bytesPerRow: plane.bytesPerRow,
      ),
    );
  }

  Future<void> _captureAndVerify() async {
    if (_step == _Step.capturing || _step == _Step.verifying) return;
    setState(() => _step = _Step.capturing);

    try {
      await _stopStream();
      final file = await _camera!.takePicture();
      final bytes = await file.readAsBytes();
      // EXIF to'g'rilash + kichraytirish (isolate'da — UI qotmaydi)
      final normalized = await compute(_normalizePhoto, bytes);
      final photo = 'data:image/jpeg;base64,${base64Encode(normalized)}';
      _lastPhoto = photo;

      if (!mounted) return;
      setState(() => _step = _Step.verifying);

      final result = await ApiService.verifyFace(
        employeeId: widget.employeeId,
        type: widget.type,
        photoDataUrl: photo,
        lat: widget.lat,
        lng: widget.lng,
        date: widget.date,
        time: widget.time,
      );

      if (!mounted) return;

      if (result['verified'] == true) {
        Navigator.of(context).pop(const FaceCheckResult(FaceCheckOutcome.verified));
        return;
      }

      _attempts += 1;
      if (_attempts >= maxAttempts) {
        await _sendRequest();
        return;
      }

      setState(() {
        _step = _Step.failed;
        _error = _reasonText(result['reason']?.toString());
      });
    } catch (e) {
      if (!mounted) return;
      _attempts += 1;
      if (_attempts >= maxAttempts) {
        await _sendRequest();
        return;
      }
      setState(() {
        _step = _Step.failed;
        _error = 'Tekshirib bo\'lmadi. Internet aloqasini tekshiring.';
      });
    }
  }

  String _reasonText(String? reason) {
    switch (reason) {
      case 'no_photo':
      case 'no_face_in_profile':
        return 'Profilingizda yuz aniqlash uchun yaroqli rasm yo\'q.';
      case 'no_face_in_capture':
        return 'Rasmda yuz aniqlanmadi. Yorug\'roq joyda qayta urinib ko\'ring.';
      default:
        return 'Xodim ma\'lumotlari mos kelmadi.';
    }
  }

  /// 3 marta xato — boshliqqa so'rov yuboramiz (vaqt so'rovda saqlanadi)
  Future<void> _sendRequest() async {
    setState(() => _step = _Step.sendingRequest);
    try {
      await ApiService.createFaceRequest(
        employeeId: widget.employeeId,
        type: widget.type,
        photoDataUrl: _lastPhoto,
        lat: widget.lat,
        lng: widget.lng,
        date: widget.date,
        time: widget.time,
      );
      if (!mounted) return;
      Navigator.of(context).pop(const FaceCheckResult(
        FaceCheckOutcome.requested,
        'Xodim aniqlanmadi',
      ));
    } catch (e) {
      if (!mounted) return;
      Navigator.of(context).pop(const FaceCheckResult(
        FaceCheckOutcome.cancelled,
        'So\'rov yuborilmadi. Internet aloqasini tekshirib qayta urining.',
      ));
    }
  }

  Future<void> _retry() async {
    setState(() {
      _step = _Step.searching;
      _error = null;
    });
    await _startStream();
  }

  @override
  void dispose() {
    _stopStream();
    _camera?.dispose();
    _detector?.close();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final camera = _camera;
    final isIn = widget.type == 'in';

    return Scaffold(
      backgroundColor: Colors.black,
      body: SafeArea(
        child: Stack(
          children: [
            // Kamera ko'rinishi
            if (camera != null && camera.value.isInitialized)
              Positioned.fill(child: CameraPreview(camera))
            else
              const Center(child: CircularProgressIndicator(color: Colors.white)),

            // Oval ramka
            if (camera != null && camera.value.isInitialized)
              Positioned.fill(
                child: CustomPaint(painter: _OvalOverlayPainter(color: _frameColor())),
              ),

            // Yuqori panel: sarlavha + yopish
            Positioned(
              top: 0,
              left: 0,
              right: 0,
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        isIn ? 'Keldi — yuz tekshiruvi' : 'Ketdi — yuz tekshiruvi',
                        style: const TextStyle(
                            color: Colors.white, fontSize: 18, fontWeight: FontWeight.bold),
                      ),
                    ),
                    IconButton(
                      onPressed: () => Navigator.of(context)
                          .pop(const FaceCheckResult(FaceCheckOutcome.cancelled)),
                      icon: const Icon(Icons.close, color: Colors.white, size: 28),
                    ),
                  ],
                ),
              ),
            ),

            // Pastki panel: holat matni
            Positioned(
              bottom: 0,
              left: 0,
              right: 0,
              child: Container(
                padding: const EdgeInsets.fromLTRB(24, 20, 24, 28),
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [Colors.transparent, Colors.black.withOpacity(0.85)],
                  ),
                ),
                child: _statusPanel(),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Color _frameColor() {
    switch (_step) {
      case _Step.blink:
        return _sawClosedEyes ? Colors.greenAccent : Colors.amber;
      case _Step.verifying:
      case _Step.capturing:
        return Colors.blueAccent;
      case _Step.failed:
        return Colors.redAccent;
      default:
        return Colors.white70;
    }
  }

  Widget _statusPanel() {
    switch (_step) {
      case _Step.initializing:
        return _statusText('Kamera ochilmoqda...', icon: Icons.photo_camera_front);
      case _Step.searching:
        return _statusText('Yuzingizni oval ichiga joylashtiring', icon: Icons.face_retouching_natural);
      case _Step.blink:
        return _statusText(
          _sawClosedEyes ? 'Endi ko\'zingizni oching' : 'Ko\'zingizni yumib oching',
          icon: Icons.remove_red_eye,
          highlight: true,
        );
      case _Step.capturing:
        return _statusText('Rasm olinmoqda...', icon: Icons.camera);
      case _Step.verifying:
        return Column(
          mainAxisSize: MainAxisSize.min,
          children: const [
            CircularProgressIndicator(color: Colors.white),
            SizedBox(height: 12),
            Text('Yuz tekshirilmoqda...',
                style: TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w600)),
          ],
        );
      case _Step.sendingRequest:
        return Column(
          mainAxisSize: MainAxisSize.min,
          children: const [
            CircularProgressIndicator(color: Colors.amber),
            SizedBox(height: 12),
            Text('So\'rov yuborilmoqda...',
                style: TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w600)),
          ],
        );
      case _Step.failed:
        return Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              _error ?? 'Yuz tasdiqlanmadi.',
              textAlign: TextAlign.center,
              style: const TextStyle(color: Colors.redAccent, fontSize: 15, fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 6),
            Text(
              'Urinish: $_attempts / $maxAttempts',
              style: const TextStyle(color: Colors.white70, fontSize: 13),
            ),
            const SizedBox(height: 14),
            SizedBox(
              width: double.infinity,
              height: 48,
              child: ElevatedButton.icon(
                onPressed: _retry,
                icon: const Icon(Icons.refresh),
                label: const Text('Qayta urinish', style: TextStyle(fontSize: 16)),
                style: ElevatedButton.styleFrom(
                  backgroundColor: Colors.white,
                  foregroundColor: Colors.black87,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                ),
              ),
            ),
          ],
        );
    }
  }

  Widget _statusText(String text, {required IconData icon, bool highlight = false}) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, color: highlight ? Colors.amber : Colors.white, size: 30),
        const SizedBox(height: 10),
        Text(
          text,
          textAlign: TextAlign.center,
          style: TextStyle(
            color: highlight ? Colors.amber : Colors.white,
            fontSize: 17,
            fontWeight: FontWeight.w700,
          ),
        ),
      ],
    );
  }
}

/// Kamera ustidagi qorong'i fon + oval "FaceID" ramkasi
class _OvalOverlayPainter extends CustomPainter {
  final Color color;
  _OvalOverlayPainter({required this.color});

  @override
  void paint(Canvas canvas, Size size) {
    final ovalWidth = size.width * 0.72;
    final ovalHeight = size.height * 0.46;
    final rect = Rect.fromCenter(
      center: Offset(size.width / 2, size.height * 0.42),
      width: ovalWidth,
      height: ovalHeight,
    );

    // Oval tashqarisini qoraytiramiz
    final overlay = Path()
      ..addRect(Rect.fromLTWH(0, 0, size.width, size.height))
      ..addOval(rect)
      ..fillType = PathFillType.evenOdd;
    canvas.drawPath(overlay, Paint()..color = Colors.black.withOpacity(0.55));

    // Oval chegarasi
    canvas.drawOval(
      rect,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3.5
        ..color = color,
    );
  }

  @override
  bool shouldRepaint(_OvalOverlayPainter oldDelegate) => oldDelegate.color != color;
}
