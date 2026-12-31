// Scalar spring and tunings from MasterKPG/rust-glass 0.5.1, animation.rs.
// Copyright (c) 2026 Mohammad Amara. MIT, see LICENSE-MIT in this folder.
// Only the scalar subset is needed to sample motion at compile time.
#![allow(dead_code)]
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Tuning {
    pub response: f32,
    pub damping: f32,
}

impl Tuning {
    pub const fn new(response: f32, damping: f32) -> Self {
        Self { response, damping }
    }
    pub const SNAP: Tuning = Tuning::new(0.22, 1.0);
    pub const SMOOTH: Tuning = Tuning::new(0.38, 0.86);
    pub const PRESS: Tuning = Tuning::new(0.36, 0.62);
    pub const BOUNCY: Tuning = Tuning::new(0.48, 0.68);
    pub(crate) const APPEAR: Tuning = Tuning::new(0.44, 0.70);
    pub(crate) const LEAVE: Tuning = Tuning::new(0.28, 1.0);
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Spring {
    pub value: f32,
    pub velocity: f32,
    started: bool,
}

impl Spring {
    pub const PRECISION: f32 = 0.002;

    pub fn new(value: f32) -> Self {
        Self {
            value,
            velocity: 0.0,
            started: true,
        }
    }

    pub fn step(&mut self, target: f32, tuning: Tuning, dt: f32) -> bool {
        self.step_within(target, tuning, dt, Self::PRECISION)
    }

    pub fn step_within(&mut self, target: f32, tuning: Tuning, dt: f32, precision: f32) -> bool {
        if !self.started {
            *self = Spring::new(target);
            return false;
        }
        if self.value == target && self.velocity == 0.0 {
            return false;
        }
        let w = std::f32::consts::TAU / tuning.response.max(0.01);
        let z = tuning.damping.clamp(0.05, 1.0);
        let x0 = self.value - target;
        let v0 = self.velocity;
        let (x, v, reach) = if z > 0.999 {
            let c = v0 + w * x0;
            let e = (-w * dt).exp();
            let (x, v) = ((x0 + c * dt) * e, (v0 - w * c * dt) * e);
            // From here x(t) = (x + c t) e^(-w t), and t e^(-w t) peaks at
            // 1 / (e w).
            (
                x,
                v,
                x.abs() + (v + w * x).abs() / (std::f32::consts::E * w),
            )
        } else {
            let wd = w * (1.0 - z * z).sqrt();
            let e = (-z * w * dt).exp();
            let (s, c) = (wd * dt).sin_cos();
            let b = (v0 + z * w * x0) / wd;
            let (x, v) = (
                e * (x0 * c + b * s),
                e * (v0 * c - (z * w * b + wd * x0) * s),
            );
            // The envelope of the oscillation from here on.
            (x, v, x.hypot((v + z * w * x) / wd))
        };
        self.value = target + x;
        self.velocity = v;
        if reach < precision {
            self.value = target;
            self.velocity = 0.0;
            return false;
        }
        true
    }

    pub fn set(&mut self, value: f32) {
        *self = Spring::new(value);
    }
}
