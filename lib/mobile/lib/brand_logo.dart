import 'package:flutter/material.dart';

/// EntryX logo "chip"i — logoning "EX" belgisiga zoom qilib, yumaloq
/// kvadratda ko'rsatadi. AppBar'larда "EX" o'rniga ishlatiladi.
class BrandLogo extends StatelessWidget {
  final double size;
  const BrandLogo({super.key, this.size = 34});

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(size * 0.26),
      child: SizedBox(
        width: size,
        height: size,
        child: Image.asset(
          'assets/logo-light.jpg',
          fit: BoxFit.cover,
          alignment: const Alignment(0, -0.4),
        ),
      ),
    );
  }
}
