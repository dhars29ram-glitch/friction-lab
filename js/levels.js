(function (global) {
  'use strict';

  const LEVELS = [
    {
      id: 1,
      title: 'First Friction',
      concept: 'Introduction to Friction',
      parTime: 4.5,
      goldTime: 3.0,
      optimalEdits: 1,
      hint: 'Rubber creates high friction (μ = 0.72) and stops the ball quickly. Tap the track to switch it to ICE (μ = 0.04)!',
      fact: 'Friction opposes relative motion. Lowering μ reduces stopping force so the ball glides much farther.',
      start: { x: 65, y: 314, vx: 195, vy: 0 },
      goal: { x: 355, y: 312, radius: 24 },
      platforms: [
        { x: 210, y: 340, w: 340, h: 22, angle: 0, material: 'rubber', locked: false }
      ],
      hazards: []
    },
    {
      id: 2,
      title: 'Ice Rink Drop',
      concept: 'Sliding on Ice',
      parTime: 5.0,
      goldTime: 3.4,
      optimalEdits: 1,
      hint: 'Wood slows the ball down before the edge. Switch the top runway to ICE so it keeps speed across the gap!',
      fact: 'On low-friction ice (μ = 0.04), deceleration a = μg is tiny, preserving horizontal launch momentum.',
      start: { x: 46, y: 195, vx: 210, vy: 0 },
      goal: { x: 355, y: 372, radius: 24 },
      platforms: [
        { x: 110, y: 220, w: 190, h: 20, angle: 0, material: 'wood', locked: false },
        { x: 315, y: 400, w: 165, h: 20, angle: 0, material: 'rubber', locked: false }
      ],
      hazards: [
        { x: 115, y: 585, w: 200, h: 16, angle: 0 }
      ]
    },
    {
      id: 3,
      title: 'Goldilocks Roll',
      concept: 'Movement on Wood',
      parTime: 5.5,
      goldTime: 3.8,
      optimalEdits: 1,
      hint: 'Ice is too fast and overshoots into the plasma laser; Rubber stops too early. Try WOOD for balanced control!',
      fact: 'Medium friction (Wood, μ = 0.28) offers controlled speed—preventing both stalling and overshooting.',
      start: { x: 46, y: 175, vx: 250, vy: 0 },
      goal: { x: 288, y: 392, radius: 24 },
      platforms: [
        { x: 115, y: 200, w: 180, h: 20, angle: 0, material: 'ice', locked: false },
        { x: 288, y: 422, w: 110, h: 20, angle: 0, material: 'rubber', locked: true }
      ],
      hazards: [
        { x: 392, y: 410, w: 50, h: 24, angle: 0 }
      ]
    },
    {
      id: 4,
      title: 'Emergency Brake',
      concept: 'Stopping with Rubber',
      parTime: 6.0,
      goldTime: 4.2,
      optimalEdits: 1,
      hint: 'The ice ramp launches the ball fast! Set the lower landing deck to RUBBER so it brakes and drops down into the portal.',
      fact: 'Rubber (μ = 0.72) creates strong braking force F_f = μN, cutting stopping distance dramatically.',
      start: { x: 46, y: 115, vx: 110, vy: 0 },
      goal: { x: 312, y: 500, radius: 25 },
      platforms: [
        { x: 105, y: 165, w: 180, h: 18, angle: 24, material: 'ice', locked: true },
        { x: 206, y: 270, w: 145, h: 20, angle: 0, material: 'ice', locked: false },
        { x: 312, y: 545, w: 96, h: 18, angle: 0, material: 'rubber', locked: true }
      ],
      hazards: [
        { x: 396, y: 238, w: 18, h: 95, angle: 0 }
      ]
    },
    {
      id: 5,
      title: 'Slope Lab',
      concept: 'Friction on Slopes',
      parTime: 8.5,
      goldTime: 6.2,
      optimalEdits: 2,
      hint: 'Static friction on Rubber locks the ball on a 15° slope! Switch the slopes to ICE so gravity pulls it down to the portal.',
      fact: 'On a slope θ, normal force is N = mg cos(θ). If μ ≥ tan(θ), static friction holds the ball completely still!',
      start: { x: 54, y: 126, vx: 0, vy: 0 },
      goal: { x: 64, y: 486, radius: 25 },
      platforms: [
        { x: 135, y: 180, w: 205, h: 18, angle: 15, material: 'rubber', locked: false },
        { x: 280, y: 330, w: 210, h: 18, angle: -16, material: 'rubber', locked: false },
        { x: 140, y: 516, w: 236, h: 20, angle: 0, material: 'wood', locked: false }
      ],
      hazards: [
        { x: 400, y: 295, w: 18, h: 85, angle: 0 }
      ]
    },
    {
      id: 6,
      title: 'Combo Track',
      concept: 'Multi-Surface Combinations',
      parTime: 9.0,
      goldTime: 6.5,
      optimalEdits: 3,
      hint: 'Chain surfaces: ICE on top to jump the gap, ICE on the middle deck to bounce off the steel wall, and RUBBER below to brake before the laser!',
      fact: 'Engineers combine low-friction slides, medium-friction guides, and high-friction brake pads in one system.',
      start: { x: 44, y: 135, vx: 205, vy: 0 },
      goal: { x: 112, y: 548, radius: 25 },
      platforms: [
        { x: 100, y: 160, w: 155, h: 18, angle: 0, material: 'wood', locked: false },
        { x: 295, y: 274, w: 175, h: 18, angle: 0, material: 'rubber', locked: false },
        { x: 396, y: 242, w: 18, h: 90, angle: 0, material: 'steel', locked: true },
        { x: 245, y: 418, w: 165, h: 18, angle: 0, material: 'ice', locked: false },
        { x: 112, y: 585, w: 100, h: 16, angle: 0, material: 'rubber', locked: true }
      ],
      hazards: [
        { x: 48, y: 398, w: 18, h: 88, angle: 0 }
      ]
    },
    {
      id: 7,
      title: 'Hazard Alley',
      concept: 'Avoiding Obstacles',
      parTime: 9.5,
      goldTime: 7.0,
      optimalEdits: 2,
      hint: 'Use WOOD on the top ramp to aim cleanly off the 42° steel bumper, then switch the lower deck to ICE to glide into the portal!',
      fact: 'Friction directly controls entry speed into bumpers—determining whether a rebound clears or hits an obstacle.',
      start: { x: 46, y: 112, vx: 95, vy: 0 },
      goal: { x: 64, y: 522, radius: 25 },
      platforms: [
        { x: 125, y: 170, w: 185, h: 18, angle: 18, material: 'ice', locked: false },
        { x: 318, y: 260, w: 86, h: 18, angle: -42, material: 'steel', locked: true },
        { x: 175, y: 435, w: 195, h: 18, angle: 0, material: 'rubber', locked: false },
        { x: 64, y: 560, w: 100, h: 16, angle: 0, material: 'rubber', locked: true }
      ],
      hazards: [
        { x: 220, y: 320, w: 65, h: 16, angle: 0 },
        { x: 350, y: 435, w: 65, h: 16, angle: 0 }
      ]
    },
    {
      id: 8,
      title: 'Traction Express',
      concept: 'Moving Platforms',
      parTime: 8.0,
      goldTime: 5.5,
      optimalEdits: 1,
      hint: 'On ICE, the moving shuttle slips right out from under the ball! Switch the shuttle to RUBBER so friction carries the ball across.',
      fact: 'Friction acts on relative motion between surfaces. High friction transfers a moving platform’s velocity to the ball!',
      start: { x: 86, y: 184, vx: 38, vy: 0 },
      goal: { x: 276, y: 282, radius: 26 },
      platforms: [
        { x: 68, y: 210, w: 86, h: 18, angle: 0, material: 'ice', locked: true },
        {
          x: 138,
          y: 310,
          w: 128,
          h: 20,
          angle: 0,
          material: 'ice',
          locked: false,
          move: { dx: 188, dy: 0, period: 3.8, phase: 4.5 }
        }
      ],
      hazards: [
        { x: 210, y: 585, w: 340, h: 16, angle: 0 }
      ]
    },
    {
      id: 9,
      title: 'Chain Reaction',
      concept: 'Complex Friction Challenge',
      parTime: 11.0,
      goldTime: 8.5,
      optimalEdits: 3,
      hint: 'Set top slope to WOOD to drop onto the moving shuttle, glide past the laser, then use WOOD below to roll into the portal!',
      fact: 'Complex systems balance acceleration, traction, and braking at each stage of motion.',
      start: { x: 44, y: 106, vx: 20, vy: 0 },
      goal: { x: 165, y: 536, radius: 26 },
      platforms: [
        { x: 96, y: 155, w: 140, h: 18, angle: 19, material: 'rubber', locked: false },
        {
          x: 175,
          y: 296,
          w: 120,
          h: 18,
          angle: 0,
          material: 'ice',
          locked: false,
          move: { dx: 126, dy: 0, period: 3.6, phase: 0.25 }
        },
        { x: 300, y: 436, w: 180, h: 18, angle: -16, material: 'rubber', locked: false },
        { x: 165, y: 572, w: 105, h: 16, angle: 0, material: 'rubber', locked: true }
      ],
      hazards: [
        { x: 268, y: 196, w: 16, h: 52, angle: 0 },
        { x: 398, y: 392, w: 18, h: 75, angle: 0 }
      ]
    },
    {
      id: 10,
      title: 'G0411 Core Finale',
      concept: 'Ultimate Friction Lab',
      parTime: 13.0,
      goldTime: 9.5,
      optimalEdits: 4,
      hint: 'Master all skills: ICE on top and the shuttle to drop right, WOOD on the return ramp to control descent speed, and ICE below to shoot cleanly into the Core!',
      fact: 'You’ve mastered μ, normal force, slope equilibrium, traction, and braking distance in FRICTION LAB – G0411 Core!',
      start: { x: 44, y: 118, vx: 165, vy: 0 },
      goal: { x: 66, y: 568, radius: 26 },
      platforms: [
        { x: 92, y: 145, w: 135, h: 18, angle: 0, material: 'wood', locked: false },
        {
          x: 180,
          y: 274,
          w: 120,
          h: 18,
          angle: 0,
          material: 'ice',
          locked: false,
          move: { dx: 115, dy: 0, period: 3.6, phase: 0.3 }
        },
        { x: 300, y: 400, w: 175, h: 18, angle: -18, material: 'rubber', locked: false },
        { x: 396, y: 342, w: 18, h: 105, angle: 0, material: 'steel', locked: true },
        { x: 162, y: 500, w: 96, h: 18, angle: 0, material: 'ice', locked: false }
      ],
      hazards: [
        { x: 272, y: 184, w: 16, h: 50, angle: 0 },
        { x: 22, y: 492, w: 16, h: 52, angle: 0 },
        { x: 260, y: 595, w: 220, h: 16, angle: 0 }
      ]
    }
  ];

  global.FL_LEVELS = LEVELS;
})(window);
