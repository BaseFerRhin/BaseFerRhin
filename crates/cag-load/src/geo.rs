//! Projection WGS84 → Lambert-93 (EPSG:2154), pour remplir `x_l93` / `y_l93` du site React.
pub fn wgs84_to_l93(lon_deg: f64, lat_deg: f64) -> (f64, f64) {
    let a = 6378137.0_f64;
    let f: f64 = 1.0 / 298.257222101;
    let e2 = 2.0 * f - f * f;
    let e = e2.sqrt();
    let (lat0, lon0, lat1, lat2) = (46.5_f64.to_radians(), 3.0_f64.to_radians(), 49.0_f64.to_radians(), 44.0_f64.to_radians());
    let (x0, y0) = (700000.0, 6600000.0);
    let m = |lat: f64| lat.cos() / (1.0 - e2 * lat.sin().powi(2)).sqrt();
    let t = |lat: f64| {
        let es = e * lat.sin();
        (std::f64::consts::FRAC_PI_4 - lat / 2.0).tan() / ((1.0 - es) / (1.0 + es)).powf(e / 2.0)
    };
    let n = (m(lat1).ln() - m(lat2).ln()) / (t(lat1).ln() - t(lat2).ln());
    let big_f = m(lat1) / (n * t(lat1).powf(n));
    let rho0 = a * big_f * t(lat0).powf(n);
    let lat = lat_deg.to_radians();
    let lon = lon_deg.to_radians();
    let rho = a * big_f * t(lat).powf(n);
    let theta = n * (lon - lon0);
    (x0 + rho * theta.sin(), y0 + rho0 - rho * theta.cos())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn strasbourg() {
        // Strasbourg ≈ (7.7521, 48.5734) → L93 ≈ (1 050 000 ; 6 840 000)
        let (x, y) = wgs84_to_l93(7.7521, 48.5734);
        assert!((x - 1_050_000.0).abs() < 3000.0 && (y - 6_840_000.0).abs() < 3000.0, "{x} {y}");
    }
}
