(function (global) {
  'use strict';

  const WORLD_WIDTH = 420;
  const WORLD_HEIGHT = 640;

  // Simplified simulation constants (1 meter = 60 px)
  const PIXELS_PER_METER = 60;
  const GRAVITY_MPS2 = 9.81;
  const GRAVITY_PX = GRAVITY_MPS2 * PIXELS_PER_METER; // 588.6 px/s^2
  const BALL_MASS_KG = 2.0;
  const BALL_RADIUS = 15;

  const MATERIALS = {
    ice: {
      id: 'ice',
      name: 'ICE',
      label: 'Low Friction',
      mu: 0.04,
      muStatic: 0.05,
      restitution: 0.12,
      topColor: '#e0f2fe',
      bodyColor: '#38bdf8',
      darkColor: '#0284c7',
      borderColor: '#bae6fd',
      glowColor: 'rgba(56, 189, 248, 0.55)',
      particleColor: '#bae6fd'
    },
    wood: {
      id: 'wood',
      name: 'WOOD',
      label: 'Medium Friction',
      mu: 0.28,
      muStatic: 0.32,
      restitution: 0.2,
      topColor: '#fde68a',
      bodyColor: '#d97706',
      darkColor: '#92400e',
      borderColor: '#fcd34d',
      glowColor: 'rgba(245, 158, 11, 0.45)',
      particleColor: '#fbbf24'
    },
    rubber: {
      id: 'rubber',
      name: 'RUBBER',
      label: 'High Friction',
      mu: 0.72,
      muStatic: 0.80,
      restitution: 0.06,
      topColor: '#fda4af',
      bodyColor: '#e11d48',
      darkColor: '#881337',
      borderColor: '#fecdd3',
      glowColor: 'rgba(244, 63, 94, 0.5)',
      particleColor: '#fb7185'
    },
    steel: {
      id: 'steel',
      name: 'STEEL',
      label: 'Lab Bumper',
      mu: 0.18,
      muStatic: 0.22,
      restitution: 0.72,
      topColor: '#e2e8f0',
      bodyColor: '#64748b',
      darkColor: '#334155',
      borderColor: '#cbd5e1',
      glowColor: 'rgba(148, 163, 184, 0.35)',
      particleColor: '#e2e8f0'
    }
  };

  const MATERIAL_ORDER = ['ice', 'wood', 'rubber'];

  const PHYSICS_FACTS = [
    'Friction is a force that opposes relative motion between two contacting surfaces.',
    'Friction force equals μ × N, where μ is the coefficient of friction and N is the normal force.',
    'Ice produces very low friction, so sliding objects retain speed and take longer to stop.',
    'Rougher or grippier materials like rubber create high friction, helping objects brake fast.',
    'On a slope of angle θ, normal force decreases to N = m × g × cos(θ).',
    'Static friction can hold a ball still on a gentle slope when μ exceeds tan(θ).',
    'On a moving platform, high friction transfers momentum so the ball rides along with it!',
    'Stopping distance grows with the square of speed: d = v² / (2 × μ × g).'
  ];

  global.FL_CONSTANTS = {
    WORLD_WIDTH,
    WORLD_HEIGHT,
    PIXELS_PER_METER,
    GRAVITY_MPS2,
    GRAVITY_PX,
    BALL_MASS_KG,
    BALL_RADIUS,
    MATERIALS,
    MATERIAL_ORDER,
    PHYSICS_FACTS
  };
})(window);
