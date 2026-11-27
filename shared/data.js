/* Shared game data - used by both the server simulation and the browser renderer. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ABA = Object.assign(root.ABA || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var ARENA = {
    width: 1920,
    height: 760,
    groundY: 610,
    leftWall: 70,
    rightWall: 1850,
    ceilY: -260
  };

  var RULES = {
    tickRate: 60,
    snapshotEvery: 3,
    roundTime: 180,
    respawnTime: 2.2,
    gravity: 2150,
    jumpVelocity: 790,
    doubleJumpVelocity: 740,
    baseWalk: 300,
    baseSprintMul: 1.55,
    baseDashSpeed: 1150,
    dashDuration: 0.16,
    dashCooldown: 1.25,
    dashIFrames: 0.22,
    blockDrainPerHit: 22,
    blockRegenPerSec: 17,
    guardMax: 100,
    hitstopLight: 0.045,
    hitstopHeavy: 0.11,
    hitstopFinish: 0.14,
    awakenGainDealt: 0.42,
    awakenGainTaken: 0.55,
    awakenHeal: 0.35,
    awakenDuration: 28,
    comboWindow: 0.42,
    maxPlayers: 5
  };

  var INPUT = {
    LEFT: 1,
    RIGHT: 2,
    UP: 4,
    DOWN: 8,
    JUMP: 16,
    SPRINT: 32,
    BLOCK: 64,
    M1: 128,
    DASH: 256,
    S1: 512,
    S2: 1024,
    S3: 2048,
    S4: 4096,
    AWAKEN: 8192
  };

  /* Ability kinds understood by the engine:
     melee, projectile, dashStrike, counter, hazard, buff, heal, grab,
     shockwave, stance, aura, freeze, meteor, barrage, vault, shield, teleportDash */

  var CHARACTERS = [
    {
      id: 'muteb',
      name: 'Muteb',
      title: 'The Gas-Propelled Speedster',
      archetype: 'Rushdown / Aerial',
      color: '#6ee7a5',
      color2: '#163d2b',
      accent: '#b6ffcf',
      hp: 95,
      walk: 350,
      sprintMul: 1.6,
      dashSpeed: 1320,
      reach: 96,
      swing: 0.86,
      appearance: {
        build: 'lean', skin: '#c98d5a', hair: '#3a2217', hairStyle: 'fluffy',
        shirt: '#15171b', pants: '#d8d8d2', shoes: '#20242a', eyes: '#2b1c12'
      },
      bio: 'Fastest thing in the arena. Turns the air itself into a weapon.',
      passive: {
        name: 'Jetstream',
        desc: 'Double-jumping releases a green gas blast that boosts his height and damages/knocks back enemies below.'
      },
      skills: [
        {
          name: 'Diable Kick Barrage', kind: 'melee', cd: 7, damage: 7, hits: 4,
          range: 112, arc: 0.9, stun: 0.32, blockable: true, vfx: 'flame',
          desc: 'Rapid flaming kicks lock the opponent in place for a free M1 extension.'
        },
        {
          name: 'Crop Dust Dash', kind: 'dashStrike', cd: 9, damage: 12, speed: 1.6,
          duration: 0.32, trail: 'gas', blockable: false, vfx: 'gas',
          desc: 'High-speed dash leaving a poisonous green cloud that bypasses block.'
        },
        {
          name: 'Skywalk Air Cannon', kind: 'projectile', cd: 8, damage: 13,
          count: 2, spread: 0, speed: 1050, size: 16, life: 1.5, blockable: true,
          vfx: 'air', rise: true,
          desc: 'Backflips up and fires two compressed air-blade kicks across the arena.'
        },
        {
          name: 'Silent But Deadly', kind: 'counter', cd: 13, damage: 24,
          duration: 1.1, guardBreak: true, vfx: 'smoke', vanish: true,
          desc: 'Counter stance: vanish in smoke and drop an axe-kick that guard-breaks.'
        }
      ],
      awakening: {
        name: 'GEAR 5: RUBBER GAS GOD',
        quote: 'My stomach is bubbling... THIS IS MY PEAK!',
        duration: 28,
        colors: { body: '#f7fbff', aura: '#b7ffd4', accent: '#8ef0b4' },
        vfx: 'steam', speedMul: 1.22, damageMul: 1.3
      },
      awakeningSkills: [
        {
          name: 'Rubber Bounce Slam', kind: 'shockwave', cd: 5, damage: 16,
          radius: 210, launch: 1.2, guardBreak: false, vfx: 'rubber',
          desc: 'Turns the ground rubber and bounces them high for follow-ups.'
        },
        {
          name: 'Bajrang Gas-Rocket Kick', kind: 'dashStrike', cd: 8, damage: 36,
          speed: 1.9, duration: 0.38, guardBreak: true, vfx: 'gas',
          desc: 'Inflated leg rocket kick. Massive guard-break and knockback.'
        },
        {
          name: 'Cartoon Spin Grab', kind: 'grab', cd: 10, damage: 32,
          duration: 0.75, unblockable: true, throw: 1, vfx: 'spin',
          desc: 'Grabs, spins them like a lasso and hurls them across the arena.'
        },
        {
          name: 'Toon Smoke Evasion', kind: 'teleportDash', cd: 4, damage: 0,
          distance: 300, iFrames: 0.55, vfx: 'smoke',
          desc: 'Elastic snap-dash with thick smoke and long invulnerability.'
        }
      ]
    },
    {
      id: 'yoseph',
      name: 'Yoseph',
      title: "The Colonel's Gunslinger",
      archetype: 'Zoner / Trapper',
      color: '#ffb648',
      color2: '#5a2a15',
      accent: '#ffe0a3',
      hp: 100,
      walk: 300,
      sprintMul: 1.55,
      dashSpeed: 1150,
      reach: 92,
      swing: 1,
      appearance: {
        build: 'heavy', skin: '#8d5534', hair: '#181310', hairStyle: 'afro',
        shirt: '#8a4b22', pants: '#17191e', shoes: '#2b211a', eyes: '#20140d'
      },
      bio: 'Keeps his distance, seasons the floor, and stops time for the perfect shot.',
      passive: {
        name: 'Secret Recipe',
        desc: 'Every 4th revolver shot applies Hot Wing Burn: 2 seconds of fire damage over time.'
      },
      skills: [
        {
          name: 'Six-Piece Combo', kind: 'projectile', cd: 6, damage: 5,
          count: 6, spread: 0.02, speed: 1250, size: 8, life: 1.25, blockable: true,
          bullet: true, vfx: 'bullet',
          desc: 'Six rapid revolver shots to poke and interrupt at range.'
        },
        {
          name: 'Grease Trap', kind: 'hazard', cd: 9, damage: 7, radius: 100,
          duration: 6.5, interval: 0.55, effect: 'burn', slow: 0.35,
          guardBreak: true, vfx: 'oil',
          desc: 'Hot oil puddle: slipping, burn damage and a guard-break.'
        },
        {
          name: 'Drumstick Snare', kind: 'hazard', cd: 8, damage: 5, radius: 88,
          duration: 5, interval: 0.6, effect: 'snare', blockable: true, vfx: 'wire',
          desc: 'Barbed-wire chicken leg snaps shut and stuns anyone entering.'
        },
        {
          name: 'Extra Crispy', kind: 'dashStrike', cd: 10, damage: 20,
          speed: 0.7, duration: 0.3, reverse: true, guardBreak: true, vfx: 'flame',
          desc: 'Flaming grease blast that guard-breaks and pushes Yoseph back.'
        }
      ],
      awakening: {
        name: "THE WORLD: FINGER LICKIN' TIME",
        quote: 'Time stops... right when my order is ready.',
        duration: 28,
        colors: { body: '#d9e7ff', aura: '#9fd4ff', accent: '#7fb5ff' },
        vfx: 'time', speedMul: 1.12, damageMul: 1.25, freeze: 4.5
      },
      awakeningSkills: [
        {
          name: 'Frozen Drumstick Volley', kind: 'projectile', cd: 4, damage: 11,
          count: 5, spread: 0.22, speed: 900, size: 14, life: 1.6, blockable: true,
          effect: 'ice', vfx: 'ice',
          desc: 'Fan of icy drumsticks that stack hitstun before time resumes.'
        },
        {
          name: 'Point-Blank Execution', kind: 'projectile', cd: 6, damage: 34,
          count: 1, speed: 1800, size: 12, life: 0.9, blockable: false,
          vfx: 'bullet',
          desc: 'Concentrated revolver round straight into a frozen opponent.'
        },
        {
          name: 'Oil Slick Mine', kind: 'hazard', cd: 7, damage: 15, radius: 110,
          duration: 8, interval: 0.45, effect: 'burn', vfx: 'oil',
          desc: 'High-damage hot oil hazards around the target.'
        },
        {
          name: 'Colossal KFC Bucket Drop', kind: 'meteor', cd: 12, damage: 52,
          radius: 190, delay: 0.9, guardBreak: true, vfx: 'bucket',
          desc: 'Giant bucket drops right as time resumes. Massive burst damage.'
        }
      ]
    },
    {
      id: 'malek',
      name: 'Malek',
      title: 'The Heavyweight Juggernaut',
      archetype: 'Tank / Grappler',
      color: '#ff7a6b',
      color2: '#5c1f19',
      accent: '#ffc1b6',
      hp: 130,
      walk: 235,
      sprintMul: 1.5,
      dashSpeed: 950,
      reach: 108,
      swing: 1.22,
      appearance: {
        build: 'huge', skin: '#f0c9a8', hair: '#101014', hairStyle: 'medium',
        shirt: '#202126', pants: '#15161a', shoes: '#0f1013', eyes: '#2b211c',
        graphic: true
      },
      bio: 'Every hit makes him stronger. Good luck moving him.',
      passive: {
        name: 'Calorie Absorption',
        desc: 'Taking damage or blocking fills a Fullness Meter, boosting M1 and skill damage by up to +25%.'
      },
      skills: [
        {
          name: 'Belly Bounce', kind: 'stance', cd: 8, duration: 1.3,
          reflect: true, reflectMul: 2, armor: true, vfx: 'shield',
          desc: 'Hyper-armor bounces melee attackers and reflects projectiles at double speed.'
        },
        {
          name: 'Sumo Belly Flop', kind: 'shockwave', cd: 9, damage: 22,
          radius: 170, guardBreak: true, vfx: 'shock',
          desc: 'Stomach-first slam releases an AoE shockwave.'
        },
        {
          name: 'Snack Break', kind: 'heal', cd: 14, amount: 15,
          armor: 3, interruptible: 0.25, vfx: 'burger',
          desc: 'Eats a burger to restore 15 HP and gain temporary super-armor.'
        },
        {
          name: 'Juggernaut Tackle', kind: 'grab', cd: 11, damage: 28,
          duration: 0.9, unblockable: true, charge: true, slam: true, vfx: 'shock',
          desc: 'Grabs the first enemy and slams them into the floor. Unblockable.'
        }
      ],
      awakening: {
        name: 'MAX CALORIE BURN: BURGER SMASH',
        quote: "I'm not fat, I'm storing kinetic energy!",
        duration: 28,
        colors: { body: '#ffd9a0', aura: '#ffb45c', accent: '#fff1c2' },
        vfx: 'burn', speedMul: 1.28, damageMul: 1.35
      },
      awakeningSkills: [
        {
          name: 'Turbo Shoulder Charge', kind: 'dashStrike', cd: 5, damage: 30,
          speed: 1.8, duration: 0.4, launch: true, vfx: 'burn',
          desc: 'Fast heavy rush that launches enemies.'
        },
        {
          name: 'Double-Patty Slam', kind: 'melee', cd: 6, damage: 20, hits: 2,
          range: 130, arc: 1, guardBreak: true, vfx: 'burger',
          desc: 'Two-hit heavy finisher that breaks guards.'
        },
        {
          name: 'Mega Belly Shockwave', kind: 'shockwave', cd: 8, damage: 28,
          radius: 300, guardBreak: true, vfx: 'shock',
          desc: 'Wide ground slam sending a huge shockwave ring.'
        },
        {
          name: 'Triple Baconator Meteor', kind: 'meteor', cd: 14, damage: 62,
          radius: 270, delay: 1.05, guardBreak: true, vfx: 'burger',
          desc: 'Colossal burger crash covering a huge area.'
        }
      ]
    },
    {
      id: 'faisal',
      name: 'Faisal',
      title: 'The Dandruff Duelist',
      archetype: 'Mid-Range / Precision Spacer',
      color: '#a5b4fc',
      color2: '#2b2f5c',
      accent: '#dbe2ff',
      hp: 100,
      walk: 300,
      sprintMul: 1.55,
      dashSpeed: 1150,
      reach: 105,
      swing: 0.95,
      appearance: {
        build: 'lean', skin: '#d8a474', hair: '#5b3a24', hairStyle: 'styled',
        shirt: '#4b5578', pants: '#4b5578', shoes: '#222638', eyes: '#26202a',
        glasses: true
      },
      bio: 'Impeccable range, impeccable style, questionable scalp.',
      passive: {
        name: 'Snowstorm Aura',
        desc: 'Every melee hit shakes loose white flakes. Five hits trigger a mini-blizzard that slows and obscures nearby enemies.'
      },
      skills: [
        {
          name: 'Star Finger: Double Extend', kind: 'melee', cd: 5, damage: 13,
          range: 178, arc: 0.55, pull: true, blockable: true, vfx: 'star',
          desc: 'Long double-finger jab that pulls the enemy into M1 range.'
        },
        {
          name: 'Head & Shoulders Flurry', kind: 'aura', cd: 7, damage: 7,
          radius: 190, cone: 1.1, duration: 1, bypassBlock: true,
          effect: 'blind', vfx: 'flake',
          desc: 'Cone of sharp flakes that stagger and partially blind.'
        },
        {
          name: 'Five-Finger Death Flick', kind: 'melee', cd: 8, damage: 22,
          range: 150, arc: 0.6, knockback: 2.2, guardBreak: true, vfx: 'star',
          desc: 'Charged flick that sends enemies flying backward.'
        },
        {
          name: 'Nail-Biter Parry', kind: 'counter', cd: 9, damage: 17,
          duration: 1.2, vfx: 'star',
          desc: 'Crossed-finger parry that counters with a forehead poke.'
        }
      ],
      awakening: {
        name: 'STAR FINGER: OVERDRIVE',
        quote: 'Yare yare... my scalp is itching for a fight.',
        duration: 28,
        colors: { body: '#eef1ff', aura: '#b8c6ff', accent: '#8fa4ff' },
        vfx: 'spectral', speedMul: 1.2, damageMul: 1.28
      },
      awakeningSkills: [
        {
          name: 'Thousand-Finger Stretching Barrage', kind: 'barrage', cd: 5,
          damage: 8, hits: 8, range: 300, interval: 0.07, vfx: 'star',
          desc: 'Rapid-fire extending fingers across the lane.'
        },
        {
          name: 'Precision Piercer', kind: 'projectile', cd: 7, damage: 32,
          count: 1, speed: 1650, size: 12, life: 1.2, blockable: true,
          vfx: 'star',
          desc: 'Long-range high-velocity finger thrust that punishes whiffs.'
        },
        {
          name: 'Blizzard Flake Vortex', kind: 'aura', cd: 8, damage: 12,
          radius: 250, duration: 2.2, effect: 'slow', vfx: 'flake',
          desc: 'Spinning blizzard field that slows and damages close attackers.'
        },
        {
          name: 'Blizzard Finger Slam', kind: 'shockwave', cd: 10, damage: 40,
          radius: 230, guardBreak: true, vfx: 'flake',
          desc: 'Massive overhead finger-and-snow impact.'
        }
      ]
    },
    {
      id: 'samer',
      name: 'Samer',
      title: 'The Torso-Tooth Terror',
      archetype: 'Heavy Melee / Aerial Control',
      color: '#f2e07b',
      color2: '#5b4f1d',
      accent: '#fff6c2',
      hp: 105,
      walk: 285,
      sprintMul: 1.52,
      dashSpeed: 1100,
      reach: 150,
      swing: 1.18,
      appearance: {
        build: 'skinnyfat', skin: '#c89163', hair: '#4a2c1c', hairStyle: 'short',
        shirt: '#f5f5f0', pants: '#17181c', shoes: '#22232a', eyes: '#2b1c14',
        buckTeeth: true, jacket: '#b98a5e'
      },
      bio: 'Two teeth the size of his torso. No further explanation needed.',
      passive: {
        name: 'Overbite Reach',
        desc: 'M1 swings use his giant buck teeth instead of fists: huge hitboxes, slightly slower.'
      },
      skills: [
        {
          name: 'Tooth Vault', kind: 'vault', cd: 8, damage: 14,
          radius: 150, launch: 1.1, blockable: true, vfx: 'tooth',
          desc: 'Pole-vaults skyward, launching nearby enemies for aerial combos.'
        },
        {
          name: 'Beaver Cleave', kind: 'melee', cd: 9, damage: 26,
          range: 160, arc: 0.85, guardBreak: true, overhead: true, vfx: 'tooth',
          desc: 'Guillotine head slam using both giant buck teeth.'
        },
        {
          name: 'Tooth-Blade Skewer', kind: 'dashStrike', cd: 8, damage: 18,
          speed: 1.55, duration: 0.34, zip: true, blockable: true, vfx: 'tooth',
          desc: 'Extends tooth-blades and zips straight to the impaled enemy.'
        },
        {
          name: 'Enamel Shield', kind: 'shield', cd: 10, duration: 2,
          reflect: true, vfx: 'tooth',
          desc: 'Tucks behind the buck teeth, blocking and knocking back melee attackers.'
        }
      ],
      awakening: {
        name: 'ENAMEL ASCENSION: SPIRIT BOMB',
        quote: 'Lend me your energy... my teeth are hungry!',
        duration: 28,
        colors: { body: '#fff8d6', aura: '#ffe07a', accent: '#fff3a8' },
        vfx: 'spirit', speedMul: 1.15, damageMul: 1.32
      },
      awakeningSkills: [
        {
          name: 'Enamel Lunge', kind: 'dashStrike', cd: 5, damage: 26,
          speed: 2, duration: 0.36, vfx: 'tooth',
          desc: 'High-reach tooth thrust that closes distance instantly.'
        },
        {
          name: 'Guillotine Bite', kind: 'melee', cd: 7, damage: 34,
          range: 170, arc: 0.9, guardBreak: true, stun: 0.7, vfx: 'tooth',
          desc: 'Heavy overhead chomp that breaks guards and stuns.'
        },
        {
          name: 'Tooth-Stilt Vault', kind: 'vault', cd: 8, damage: 22,
          radius: 240, launch: 1.4, shockwave: true, vfx: 'tooth',
          desc: 'High-altitude launch with a wide shockwave landing.'
        },
        {
          name: 'Super Enamel Spirit Bomb', kind: 'meteor', cd: 16, damage: 68,
          radius: 340, delay: 1.2, guardBreak: true, vfx: 'spirit',
          desc: 'Hurls a giant glowing sphere down for an arena-wide explosion.'
        }
      ]
    }
  ];

  var BY_ID = {};
  CHARACTERS.forEach(function (c) { BY_ID[c.id] = c; });

  return {
    ARENA: ARENA,
    RULES: RULES,
    INPUT: INPUT,
    CHARACTERS: CHARACTERS,
    characterById: function (id) { return BY_ID[id] || CHARACTERS[0]; }
  };
});
