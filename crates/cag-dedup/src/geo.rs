//! WGS84 → Lambert 93 (conique conforme, ellipsoïde GRS80, constantes IGN).
pub fn to_l93(lon: f64, lat: f64) -> (f64, f64) {
    const E: f64 = 0.081_819_191_042_816;
    const N: f64 = 0.725_607_765_053_267;
    const C: f64 = 11_754_255.426_096;
    const XS: f64 = 700_000.0;
    const YS: f64 = 12_655_612.049_876;
    let phi = lat.to_radians();
    let iso = ((std::f64::consts::FRAC_PI_4 + phi / 2.0).tan() * ((1.0 - E * phi.sin()) / (1.0 + E * phi.sin())).powf(E / 2.0)).ln();
    let r = C * (-N * iso).exp();
    let g = N * (lon - 3.0).to_radians();
    (XS + r * g.sin(), YS - r * g.cos())
}

/// Lambert 93 → WGS84 (longitude, latitude), par itération sur la latitude isométrique.
pub fn to_wgs84(x: f64, y: f64) -> (f64, f64) {
    const E: f64 = 0.081_819_191_042_816;
    const N: f64 = 0.725_607_765_053_267;
    const C: f64 = 11_754_255.426_096;
    let (dx, dy) = (x - 700_000.0, 12_655_612.049_876 - y);
    let iso = -(dx.hypot(dy) / C).ln() / N;
    let mut phi = 2.0 * iso.exp().atan() - std::f64::consts::FRAC_PI_2;
    for _ in 0..12 {
        let s = E * phi.sin();
        phi = 2.0 * (((1.0 + s) / (1.0 - s)).powf(E / 2.0) * iso.exp()).atan() - std::f64::consts::FRAC_PI_2;
    }
    (3.0 + (dx.atan2(dy) / N).to_degrees(), phi.to_degrees())
}

#[cfg(test)]
mod tests {
    #[test]
    fn furdenheim_ea_fr() {
        // ea_fr.dbf donne les deux systèmes pour l'EA 67 150 0014
        let (x, y) = super::to_l93(7.555808, 48.610969);
        assert!((x - 1_035_666.0).abs() < 3.0 && (y - 6_844_216.0).abs() < 3.0, "{x} {y}");
    }

    #[test]
    fn aller_retour() {
        let (x, y) = super::to_l93(7.555808, 48.610969);
        let (lon, lat) = super::to_wgs84(x, y);
        assert!((lon - 7.555808).abs() < 1e-7 && (lat - 48.610969).abs() < 1e-7, "{lon} {lat}");
    }
}
