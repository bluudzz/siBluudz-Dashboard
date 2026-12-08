// Default master game configuration for Roblox "Pet Garden Realms"
// Mirrors ReplicatedStorage.Configs.* & WeatherService 1:1 so every value can be edited live on sibluudz.my.id

export const DEFAULT_PET_GARDEN_CONFIG = {
  pets: {
    sprout_bunny: {
      Id: 'sprout_bunny',
      Name: 'Sprout Bunny',
      Rarity: 'Common',
      MoveStyle: 'Hop',
      DefaultRole: 'Archer',
      ReleaseCoins: 30,
      BaseStats: { ATK: 11.0, DEF: 4, STT: 100.0, INT: 10.5, AGT: 14.0 },
      Skill: {
        Name: 'Quick Nibble',
        Type: 'Garden',
        BaseCooldown: 22,
        ReduceSeconds: 5,
        Description: 'Kurangi sisa waktu tumbuh tanaman sebesar 5 detik.',
      },
    },
    puddle_turtle: {
      Id: 'puddle_turtle',
      Name: 'Puddle Turtle',
      Rarity: 'Uncommon',
      MoveStyle: 'Walk',
      DefaultRole: 'Fighter',
      ReleaseCoins: 70,
      BaseStats: { ATK: 13.0, DEF: 8, STT: 125.0, INT: 14.5, AGT: 11.5 },
      Skill: {
        Name: 'Water Splash',
        Type: 'Garden',
        BaseCooldown: 24,
        SpeedBoost: 0.15,
        Duration: 10,
        Description: 'Menyiram kebun otomatis, +15% kecepatan tumbuh selama 10 detik.',
      },
    },
    honey_bee: {
      Id: 'honey_bee',
      Name: 'Honey Glider Bee',
      Rarity: 'Rare',
      MoveStyle: 'Fly',
      DefaultRole: 'Mage',
      ReleaseCoins: 160,
      BaseStats: { ATK: 16.0, DEF: 6, STT: 115.0, INT: 21.0, AGT: 15.5 },
      Skill: {
        Name: 'Golden Pollen',
        Type: 'Garden',
        BaseCooldown: 26,
        MutationChance: 0.10,
        MutationTarget: 'Gold',
        Description: 'Peluang 10% mengubah tanaman tumbuh menjadi mutasi Gold.',
      },
    },
    ember_fox: {
      Id: 'ember_fox',
      Name: 'Ember Kitsune',
      Rarity: 'Epic',
      MoveStyle: 'Hop',
      DefaultRole: 'Fighter',
      ReleaseCoins: 380,
      BaseStats: { ATK: 25.5, DEF: 8, STT: 130.0, INT: 23.0, AGT: 17.5 },
      Skill: {
        Name: 'Foxfire Dash',
        Type: 'Boss',
        BaseCooldown: 10,
        DamageMultiplier: 1.75,
        Description: 'Terjangan api cepat ke musuh latihan.',
      },
    },
    storm_griffin: {
      Id: 'storm_griffin',
      Name: 'Stormwing Griffin',
      Rarity: 'Legendary',
      MoveStyle: 'Fly',
      DefaultRole: 'Archer',
      ReleaseCoins: 950,
      BaseStats: { ATK: 35.0, DEF: 11, STT: 150.0, INT: 33.5, AGT: 19.5 },
      Skill: {
        Name: 'Thunder Dive',
        Type: 'Hybrid',
        BaseCooldown: 11,
        DamageMultiplier: 1.95,
        MutationChance: 0.08,
        MutationTarget: 'Shocked',
        Description: 'Menyambar musuh & memberi peluang mutasi Shocked di kebun.',
      },
    },
    cosmic_dragon: {
      Id: 'cosmic_dragon',
      Name: 'Astral Kitsune Dragon',
      Rarity: 'Mythic',
      MoveStyle: 'Fly',
      DefaultRole: 'Mage',
      ReleaseCoins: 2600,
      BaseStats: { ATK: 47.0, DEF: 14, STT: 175.0, INT: 46.0, AGT: 21.0 },
      Skill: {
        Name: 'Starfall Breath',
        Type: 'Hybrid',
        BaseCooldown: 12,
        DamageMultiplier: 2.25,
        MutationChance: 0.04,
        MutationTarget: 'Cosmic',
        Description: 'Hujan meteor kosmik AoE & aura peluang mutasi Cosmic.',
      },
    },
  },

  combatRoles: {
    Fighter: {
      Id: 'Fighter',
      Name: 'Tank / Fighter',
      ShortName: 'Tank',
      AttackRange: 6.5,
      BaseInterval: 1.30,
      DamageMult: 1.12,
      OwnerDamageReduction: 0.12,
      MaxOwnerReduction: 0.30,
      TauntRadius: 18,
      Description: 'Maju menerjang dekat, menarik aggro Tunas Latihan, & kurangi damage ke pemilik (-12%).',
    },
    Mage: {
      Id: 'Mage',
      Name: 'Magic + Heal',
      ShortName: 'Magic',
      AttackRange: 18.0,
      BaseInterval: 1.55,
      DamageMult: 0.96,
      SplashRadius: 9.0,
      HealInterval: 6.0,
      BaseHeal: 7,
      HealNatFactor: 0.40,
      Description: 'Bola sihir AoE (radius 9m) & pulihkan HP pemilik otomatis tiap 6 detik.',
    },
    Archer: {
      Id: 'Archer',
      Name: 'Pemanah',
      ShortName: 'Panah',
      AttackRange: 26.0,
      BaseInterval: 0.96,
      DamageMult: 1.04,
      Description: 'Menjaga jarak aman (26m) & menembakkan proyektil cepat bertubi-tubi.',
    },
  },

  petSkills: {
    bunny_quick_nibble: { Id: 'bunny_quick_nibble', PetId: 'sprout_bunny', Name: 'Quick Nibble', ShortTag: 'QN', Kind: 'Garden', ManaCost: 11, Cooldown: 6.5, AtkMult: 1.30, GardenReduceSec: 5, Description: 'Kebun: -5d waktu tumbuh tanaman | Latihan: Gigitan cepat 130% ATK.' },
    bunny_leaf_volley: { Id: 'bunny_leaf_volley', PetId: 'sprout_bunny', Name: 'Leaf Volley', ShortTag: 'LV', Kind: 'Combat', ManaCost: 13, Cooldown: 6.5, AtkMult: 1.20, IntMult: 0.45, Description: 'Menembakkan daun tajam (120% ATK + 45% INT) ke musuh.' },
    bunny_lucky_clover: { Id: 'bunny_lucky_clover', PetId: 'sprout_bunny', Name: 'Lucky Clover', ShortTag: 'LC', Kind: 'Support', ManaCost: 14, Cooldown: 11, OwnerCritChanceAdd: 16, BuffDuration: 6, Description: 'Memberi pemilik +16% Peluang Critical selama 6 detik.' },
    bunny_dew_hop: { Id: 'bunny_dew_hop', PetId: 'sprout_bunny', Name: 'Dew Hop', ShortTag: 'DH', Kind: 'Support', ManaCost: 13, Cooldown: 9, HealOwnerBase: 9, HealOwnerIntMult: 0.35, HealSelfPct: 0.22, Description: 'Embun segar memulihkan HP pemilik & +22% HP Pet sendiri.' },

    turtle_shell_bash: { Id: 'turtle_shell_bash', PetId: 'puddle_turtle', Name: 'Shell Bash', ShortTag: 'SB', Kind: 'Combat', ManaCost: 12, Cooldown: 6.5, AtkMult: 1.45, Description: 'Hantaman cangkang keras (145% ATK) & menarik perhatian Tunas.' },
    turtle_water_splash: { Id: 'turtle_water_splash', PetId: 'puddle_turtle', Name: 'Water Splash', ShortTag: 'WS', Kind: 'Garden', ManaCost: 14, Cooldown: 8, IntMult: 1.30, IsAoE: true, GardenSpeedBoost: 0.15, Description: 'Kebun: Siram otomatis +15% tumbuh | Latihan: Cipratan air AoE (130% INT).' },
    turtle_aqua_guard: { Id: 'turtle_aqua_guard', PetId: 'puddle_turtle', Name: 'Aqua Guard', ShortTag: 'AG', Kind: 'Support', ManaCost: 15, Cooldown: 10, HealOwnerBase: 11, HealOwnerIntMult: 0.38, HealSelfPct: 0.28, OwnerRegenAdd: 2, BuffDuration: 8, Description: 'Memulihkan +28% HP Pet dan HP pemilik. Regen pemilik +2 HP tiap 2,5 detik selama 8 detik.' },
    turtle_tidal_wave: { Id: 'turtle_tidal_wave', PetId: 'puddle_turtle', Name: 'Tidal Wave', ShortTag: 'TW', Kind: 'Magic', ManaCost: 16, Cooldown: 8, IntMult: 1.55, IsAoE: true, Description: 'Gelombang pasang AoE menghantam musuh sebesar 155% INT.' },

    bee_nectar_mend: { Id: 'bee_nectar_mend', PetId: 'honey_bee', Name: 'Nectar Mend', ShortTag: 'NM', Kind: 'Support', ManaCost: 15, Cooldown: 7, HealOwnerBase: 12, HealOwnerIntMult: 0.48, HealSelfPct: 0.24, Description: 'Madu penyembuh memulihkan HP pemilik (12 + 48% INT) & HP Pet.' },
    bee_golden_pollen: { Id: 'bee_golden_pollen', PetId: 'honey_bee', Name: 'Golden Pollen', ShortTag: 'GP', Kind: 'Garden', ManaCost: 15, Cooldown: 8, IntMult: 1.40, IsAoE: true, MutationChance: 0.10, MutationTarget: 'Gold', Description: 'Kebun: Peluang 10% mutasi Gold | Latihan: Serbuk emas AoE (140% INT).' },
    bee_swarm_sting: { Id: 'bee_swarm_sting', PetId: 'honey_bee', Name: 'Swarm Sting', ShortTag: 'SS', Kind: 'Combat', ManaCost: 14, Cooldown: 7, AtkMult: 1.50, OwnerLifestealAdd: 8, BuffDuration: 5, Description: 'Sengatan cepat (150% ATK) & +8% Lifesteal pemilik selama 5 detik.' },
    bee_royal_jelly: { Id: 'bee_royal_jelly', PetId: 'honey_bee', Name: 'Royal Jelly', ShortTag: 'RJ', Kind: 'Support', ManaCost: 14, Cooldown: 10, RestoreOwnerMana: 22, OwnerCritChanceAdd: 15, BuffDuration: 6, Description: 'Memulihkan +22 Mana pemilik & memberi +15% Peluang Critical.' },

    fox_foxfire_dash: { Id: 'fox_foxfire_dash', PetId: 'ember_fox', Name: 'Foxfire Dash', ShortTag: 'FD', Kind: 'Combat', ManaCost: 16, Cooldown: 7.5, AtkMult: 1.75, Description: 'Terjangan api rubah menebas musuh sebesar 175% ATK.' },
    fox_cinder_orb: { Id: 'fox_cinder_orb', PetId: 'ember_fox', Name: 'Cinder Orb', ShortTag: 'CO', Kind: 'Magic', ManaCost: 17, Cooldown: 8, IntMult: 1.65, IsAoE: true, Description: 'Bola bara api meledak AoE membakar musuh sebesar 165% INT.' },
    fox_flame_fang: { Id: 'fox_flame_fang', PetId: 'ember_fox', Name: 'Flame Fang', ShortTag: 'FF', Kind: 'Combat', ManaCost: 15, Cooldown: 8, AtkMult: 1.55, OwnerLifestealAdd: 12, BuffDuration: 6, Description: 'Gigitan taring api (155% ATK) & +12% Lifesteal ke pemilik (6d).' },
    fox_blazing_spirit: { Id: 'fox_blazing_spirit', PetId: 'ember_fox', Name: 'Blazing Spirit', ShortTag: 'BS', Kind: 'Support', ManaCost: 18, Cooldown: 12, OwnerCritChanceAdd: 20, OwnerCritDamageAdd: 25, BuffDuration: 6, Description: 'Semangat api: +20% Crit Chance & +25% Crit Damage pemilik (6d).' },

    griffin_thunder_dive: { Id: 'griffin_thunder_dive', PetId: 'storm_griffin', Name: 'Thunder Dive', ShortTag: 'TD', Kind: 'Combat', ManaCost: 19, Cooldown: 8, AtkMult: 1.95, MutationChance: 0.08, MutationTarget: 'Shocked', Description: 'Menyambar musuh (195% ATK) & peluang 8% mutasi Shocked di kebun.' },
    griffin_chain_lightning: { Id: 'griffin_chain_lightning', PetId: 'storm_griffin', Name: 'Chain Lightning', ShortTag: 'CL', Kind: 'Magic', ManaCost: 20, Cooldown: 8, IntMult: 1.85, IsAoE: true, Description: 'Sambaran petir berantai AoE mengenai Golem & Tunas (185% INT).' },
    griffin_gale_feathers: { Id: 'griffin_gale_feathers', PetId: 'storm_griffin', Name: 'Gale Feathers', ShortTag: 'GF', Kind: 'Combat', ManaCost: 17, Cooldown: 6.5, AtkMult: 1.35, IntMult: 0.55, Description: 'Hujan bulu badai cepat (135% ATK + 55% INT).' },
    griffin_tempest_eye: { Id: 'griffin_tempest_eye', PetId: 'storm_griffin', Name: 'Tempest Eye', ShortTag: 'TE', Kind: 'Support', ManaCost: 18, Cooldown: 11, RestoreOwnerMana: 26, OwnerCritChanceAdd: 24, BuffDuration: 7, Description: 'Fokus mata badai: +24% Crit Chance & pulihkan +26 Mana pemilik.' },

    dragon_starfall_breath: { Id: 'dragon_starfall_breath', PetId: 'cosmic_dragon', Name: 'Starfall Breath', ShortTag: 'SF', Kind: 'Magic', ManaCost: 23, Cooldown: 9, AtkMult: 0.65, IntMult: 1.65, IsAoE: true, MutationChance: 0.04, MutationTarget: 'Cosmic', Description: 'Hujan meteor kosmik AoE (165% INT + 65% ATK) & aura mutasi Cosmic.' },
    dragon_void_claw: { Id: 'dragon_void_claw', PetId: 'cosmic_dragon', Name: 'Void Claw', ShortTag: 'VC', Kind: 'Combat', ManaCost: 21, Cooldown: 7.5, AtkMult: 2.15, OwnerLifestealAdd: 15, BuffDuration: 6, Description: 'Cakar dimensi (215% ATK) & memberi +15% Lifesteal ke pemilik (6d).' },
    dragon_astral_blessing: { Id: 'dragon_astral_blessing', PetId: 'cosmic_dragon', Name: 'Astral Blessing', ShortTag: 'AB', Kind: 'Support', ManaCost: 22, Cooldown: 9, HealOwnerBase: 18, HealOwnerIntMult: 0.55, RestoreOwnerMana: 30, HealSelfPct: 0.30, Description: 'Berkah bintang: pulihkan HP + 30 Mana pemilik & +30% HP Pet.' },
    dragon_supernova_crit: { Id: 'dragon_supernova_crit', PetId: 'cosmic_dragon', Name: 'Supernova Surge', ShortTag: 'SN', Kind: 'Support', ManaCost: 24, Cooldown: 12, IntMult: 1.45, IsAoE: true, OwnerCritChanceAdd: 28, OwnerCritDamageAdd: 40, BuffDuration: 7, Description: 'Ledakan bintang AoE (145% INT) + +28% Crit Chance & +40% Crit DMG (7d).' },
  },

  weightSystem: {
    hatchWeightRanges: [
      { MinWeight: 0.50, MaxWeight: 3.50, Chance: 80 },
      { MinWeight: 3.51, MaxWeight: 5.50, Chance: 10 },
      { MinWeight: 5.51, MaxWeight: 8.50, Chance: 7 },
      { MinWeight: 8.51, MaxWeight: 99.90, Chance: 3 },
    ],
    weightBands: [
      { MinWeight: 1.00, MaxWeight: 3.00, MinScale: 0.95, MaxScale: 1.28, MinStatMult: 1.00, MaxStatMult: 1.15 },
      { MinWeight: 3.01, MaxWeight: 7.00, MinScale: 1.45, MaxScale: 2.05, MinStatMult: 1.18, MaxStatMult: 1.45 },
      { MinWeight: 7.01, MaxWeight: 15.00, MinScale: 2.65, MaxScale: 3.80, MinStatMult: 1.50, MaxStatMult: 1.95 },
    ],
    minModelScale: 0.80,
    maxScale: 4.00,
    maxWeightKg: 18.00,
  },

  mutations: {
    Normal: { Name: 'Normal', CropValueMult: 1.0, CropExpMult: 1.0, PetStatMult: 1.00, TransferChance: 0.0, Announce: false },
    Gold: { Name: 'Gold', CropValueMult: 2.5, CropExpMult: 2.5, PetStatMult: 1.12, TransferChance: 0.08, Announce: false },
    Shocked: { Name: 'Shocked', CropValueMult: 4.0, CropExpMult: 4.0, PetStatMult: 1.22, TransferChance: 0.05, Announce: false },
    Rainbow: { Name: 'Rainbow', CropValueMult: 6.0, CropExpMult: 6.0, PetStatMult: 1.35, TransferChance: 0.03, Announce: false },
    Cosmic: { Name: 'Cosmic', CropValueMult: 10.0, CropExpMult: 10.0, PetStatMult: 1.50, TransferChance: 0.018, Announce: true },
  },

  eggs: {
    sprout_egg: {
      Id: 'sprout_egg',
      Name: 'Common Egg',
      Price: 80,
      HatchTime: 3,
      Drops: [
        { PetId: 'sprout_bunny', Weight: 46 },
        { PetId: 'puddle_turtle', Weight: 28 },
        { PetId: 'honey_bee', Weight: 16 },
        { PetId: 'ember_fox', Weight: 8 },
        { PetId: 'storm_griffin', Weight: 2 },
      ],
    },
    garden_egg: {
      Id: 'garden_egg',
      Name: 'Rare Egg',
      Price: 420,
      HatchTime: 4,
      Drops: [
        { PetId: 'sprout_bunny', Weight: 20 },
        { PetId: 'puddle_turtle', Weight: 32 },
        { PetId: 'honey_bee', Weight: 26 },
        { PetId: 'ember_fox', Weight: 16 },
        { PetId: 'storm_griffin', Weight: 6 },
      ],
    },
    crystal_egg: {
      Id: 'crystal_egg',
      Name: 'Epic Egg',
      Price: 1050,
      HatchTime: 4,
      Drops: [
        { PetId: 'puddle_turtle', Weight: 24 },
        { PetId: 'honey_bee', Weight: 32 },
        { PetId: 'ember_fox', Weight: 26 },
        { PetId: 'storm_griffin', Weight: 14 },
        { PetId: 'cosmic_dragon', Weight: 4 },
      ],
    },
    mythic_egg: {
      Id: 'mythic_egg',
      Name: 'Mythic Egg',
      Price: 2200,
      HatchTime: 5,
      Drops: [
        { PetId: 'puddle_turtle', Weight: 12 },
        { PetId: 'honey_bee', Weight: 26 },
        { PetId: 'ember_fox', Weight: 32 },
        { PetId: 'storm_griffin', Weight: 22 },
        { PetId: 'cosmic_dragon', Weight: 8 },
      ],
    },
    forest_boss_egg: {
      Id: 'forest_boss_egg',
      Name: 'Boss Egg',
      Price: 0,
      HatchTime: 5,
      Drops: [
        { PetId: 'puddle_turtle', Weight: 10 },
        { PetId: 'honey_bee', Weight: 20 },
        { PetId: 'ember_fox', Weight: 34 },
        { PetId: 'storm_griffin', Weight: 24 },
        { PetId: 'cosmic_dragon', Weight: 12 },
      ],
    },
  },

  crops: {
    items: {
      berry_seed: { Id: 'berry_seed', CropName: 'Sweet Berry', SeedName: 'Sweet Berry Seed', SeedPrice: 10, GrowTime: 15, BaseSellPrice: 18, FeedExp: 15 },
      carrot_seed: { Id: 'carrot_seed', CropName: 'Crunchy Carrot', SeedName: 'Crunchy Carrot Seed', SeedPrice: 35, GrowTime: 30, BaseSellPrice: 60, FeedExp: 45 },
      melon_seed: { Id: 'melon_seed', CropName: 'Hydro Melon', SeedName: 'Hydro Melon Seed', SeedPrice: 120, GrowTime: 60, BaseSellPrice: 210, FeedExp: 140 },
      starfruit_seed: { Id: 'starfruit_seed', CropName: 'Starlight Fruit', SeedName: 'Starlight Fruit Seed', SeedPrice: 450, GrowTime: 120, BaseSellPrice: 800, FeedExp: 500 },
      dragon_pepper: { Id: 'dragon_pepper', CropName: 'Dragon Ember Fruit', SeedName: 'Dragon Ember Seed', SeedPrice: 1500, GrowTime: 240, BaseSellPrice: 2800, FeedExp: 1800 },
    },
    baseMutationChances: [
      { Mutation: 'Cosmic', Chance: 0.005 },
      { Mutation: 'Rainbow', Chance: 0.020 },
      { Mutation: 'Shocked', Chance: 0.045 },
      { Mutation: 'Gold', Chance: 0.100 },
    ],
    fertilizerSpeedBonus: 0.50,
  },

  shop: {
    rotationIntervalSeconds: 300,
    seedPool: [
      { Id: 'berry_seed', AppearChance: 1.00, MinStock: 8, MaxStock: 15 },
      { Id: 'carrot_seed', AppearChance: 0.95, MinStock: 5, MaxStock: 10 },
      { Id: 'melon_seed', AppearChance: 0.75, MinStock: 3, MaxStock: 6 },
      { Id: 'starfruit_seed', AppearChance: 0.45, MinStock: 1, MaxStock: 4 },
      { Id: 'dragon_pepper', AppearChance: 0.25, MinStock: 1, MaxStock: 2 },
    ],
    eggPool: [
      { Id: 'sprout_egg', AppearChance: 1.00, MinStock: 3, MaxStock: 6 },
      { Id: 'garden_egg', AppearChance: 0.70, MinStock: 1, MaxStock: 3 },
      { Id: 'crystal_egg', AppearChance: 0.50, MinStock: 1, MaxStock: 3 },
      { Id: 'mythic_egg', AppearChance: 0.30, MinStock: 1, MaxStock: 2 },
    ],
  },

  gears: {
    reclaim: { Id: 'reclaim', Name: 'Reclaim', Type: 'PlotTool', Description: 'Pilih tanaman untuk mengubahnya kembali menjadi satu bibit.' },
    trowel: { Id: 'trowel', Name: 'Trowel', Type: 'PlotTool', Description: 'Pilih tanaman, lalu pilih tanah kosong untuk memindahkannya.' },
    watering_can: { Id: 'watering_can', Name: 'Watering Can', Type: 'Watering', Price: 45, GrantUses: 10, InstantReduceRatio: 0.25, MinReduceSeconds: 6, WateredSpeedBonus: 0.35, Description: '+10x Siram | Potong 25% waktu & +35% cepat tumbuh' },
    basic_sprinkler: { Id: 'basic_sprinkler', Name: 'Basic Garden Sprinkler', Type: 'Sprinkler', Price: 350, GrantUses: 1, Duration: 300, SpeedBonus: 0.45, LuckBonus: 0.25, Description: 'Aktif 5 Menit | +45% Cepat Tumbuh & +25% Mutasi' },
    mega_sprinkler: { Id: 'mega_sprinkler', Name: 'Master Hydro Sprinkler', Type: 'Sprinkler', Price: 1500, GrantUses: 1, Duration: 600, SpeedBonus: 1.00, LuckBonus: 1.00, Description: 'Aktif 10 Menit | +100% Cepat Tumbuh & 2x Mutasi' },
  },

  potions: {
    growth_potion: { Id: 'growth_potion', Name: 'Growth Elixir', ShortName: 'Growth', Price: 80, Duration: 300, GrowthSpeedBonus: 0.75, Description: 'Aktif 5 Menit | +75% Cepat Tumbuh Semua Tanaman' },
    luck_potion: { Id: 'luck_potion', Name: 'Lucky Mutation Potion', ShortName: 'Luck', Price: 250, Duration: 300, MutationLuckBonus: 0.75, CritChanceBonus: 15, Description: 'Aktif 5 Menit | +75% Hoki Mutasi & +15% Crit Chance' },
    strength_potion: { Id: 'strength_potion', Name: 'Titan Fury Potion', ShortName: 'Fury', Price: 450, Duration: 300, BossDamageBonus: 0.60, CritChanceBonus: 25, CritDamageBonus: 50, Description: 'Aktif 5 Menit | +60% Damage, +25% Crit Chance & +50% Crit DMG' },
  },

  weapons: {
    meleeTriggerRadius: 8,
    rangedTriggerRadius: 48,
    items: {
      wooden_stick: { Id: 'wooden_stick', Name: 'Wooden Garden Stick', Category: 'Melee', Damage: 20, Cooldown: 0.55, Range: 8, LifestealPct: 0, ManaGainOnHit: 5, Price: 0, RequiredBossKills: 0 },
      iron_trowel: { Id: 'iron_trowel', Name: 'Iron Trowel Sword', Category: 'Melee', Damage: 35, Cooldown: 0.50, Range: 8, LifestealPct: 6, ManaGainOnHit: 6, Price: 350, RequiredBossKills: 2 },
      vine_cleaver: { Id: 'vine_cleaver', Name: 'Ancient Vine Cleaver', Category: 'Melee', Damage: 58, Cooldown: 0.48, Range: 8, LifestealPct: 9, HPRegenAmount: 2, ManaGainOnHit: 8, Price: 1400, RequiredBossKills: 6 },
      astral_scythe: { Id: 'astral_scythe', Name: 'Astral Bloom Scythe', Category: 'Melee', Damage: 96, Cooldown: 0.44, Range: 8, LifestealPct: 13, ManaGainOnHit: 10, Price: 4800, RequiredBossKills: 14 },
      acorn_slingshot: { Id: 'acorn_slingshot', Name: 'Acorn Slingshot', Category: 'Ranged', Damage: 15, Cooldown: 0.62, Range: 48, LifestealPct: 0, ManaCost: 4, ProjectileSpeed: 85, Price: 0, RequiredBossKills: 0 },
      thorn_crossbow: { Id: 'thorn_crossbow', Name: 'Thorn Crossbow', Category: 'Ranged', Damage: 28, Cooldown: 0.56, Range: 48, LifestealPct: 4, HealOnHit: 2, ManaCost: 6, ProjectileSpeed: 105, Price: 380, RequiredBossKills: 2 },
      sunbeam_staff: { Id: 'sunbeam_staff', Name: 'Sunbeam Scepter', Category: 'Ranged', Damage: 48, Cooldown: 0.50, Range: 48, LifestealPct: 7, ManaCost: 8, ProjectileSpeed: 95, Price: 1500, RequiredBossKills: 6 },
      astral_starbow: { Id: 'astral_starbow', Name: 'Astral Starbow', Category: 'Ranged', Damage: 80, Cooldown: 0.45, Range: 48, LifestealPct: 11, ManaCost: 10, ProjectileSpeed: 120, Price: 5000, RequiredBossKills: 14 },
    },
  },

  boss: {
    Name: 'Golem Pelatih Hutan',
    ZoneDisplayName: 'Tempat Latihan',
    MaxHP: 2200,
    RespawnTime: 9,
    MoveSpeed: 9.0,
    MeleeRange: 10.0,
    MeleeDamage: 6,
    MeleeCooldown: 2.6,
    SkillInterval: 8.0,
    AttackDamage: 11,
    AttackRadius: 17,
    TelegraphDuration: 1.55,
    PlayerMaxAttackRange: 48,
    PetEngageRadius: 65,
    VolcanicRealmRequiredKills: 15,
    Skills: {
      RootSlam: { Name: 'Hentakan Akar', Damage: 11, Radius: 17, Telegraph: 1.55 },
      SummonMinions: { Name: 'Panggilan Tunas', Telegraph: 1.15 },
      ThornLine: { Name: 'Jalur Duri', Damage: 9, Length: 32, Width: 6.2, Telegraph: 1.45 },
    },
    Minion: {
      Name: 'Tunas Latihan',
      MaxHP: 95,
      MoveSpeed: 12.5,
      MeleeRange: 5.2,
      MeleeDamage: 3,
      MeleeCooldown: 1.9,
      MaxActive: 4,
      SpawnPerCast: 2,
      CoinDrop: 18,
      PetExpDrop: 16,
    },
    Rewards: {
      MinDamageShare: 0.05,
      MinCoins: 120,
      MaxCoins: 260,
      MinPetExp: 60,
      MaxPetExp: 110,
      BonusSeedId: 'starfruit_seed',
      BonusSeedCount: 1,
      BossEggId: 'forest_boss_egg',
      BaseEggDropChance: 0.10,
      MaxEggDropChance: 0.35,
    },
  },

  upgrades: {
    hotbarMaxSlots: 10,
    petEquipSlots: {
      BaseSlots: 1,
      MaxSlots: 3,
      Tier2: { TargetSlots: 2, RequiredBossKills: 2, CostCoins: 800 },
      Tier3: { TargetSlots: 3, RequiredBossKills: 6, CostCoins: 2500 },
    },
    gardenPetSlots: {
      BaseSlots: 2,
      MaxSlots: 6,
      Tier3CostCoins: 500,
      Tier4CostCoins: 1200,
      Tier5CostCoins: 2500,
      Tier6CostCoins: 4500,
    },
  },

  weather: {
    durationSeconds: 90,
    types: [
      { Id: 'Clear', Name: 'Cerah (Clear)', Weight: 45, GrowthBonus: 0.00, Brightness: 3.0, Announce: false },
      { Id: 'Rain', Name: 'Hujan Subur (Rain)', Weight: 30, GrowthBonus: 0.35, Brightness: 1.7, Announce: false },
      { Id: 'Thunderstorm', Name: 'Badai Petir (Thunderstorm)', Weight: 17, GrowthBonus: 0.25, Brightness: 1.35, Announce: true },
      { Id: 'MeteorShower', Name: 'Hujan Meteor (Meteor Shower)', Weight: 8, GrowthBonus: 0.20, Brightness: 1.5, Announce: true },
    ],
  },
}

export function cloneDefaultPetGardenConfig() {
  return structuredClone(DEFAULT_PET_GARDEN_CONFIG)
}

export function deepMergeConfig(target, source) {
  if (!source || typeof source !== 'object') return target
  if (Array.isArray(source)) {
    return structuredClone(source)
  }
  const out = target && typeof target === 'object' && !Array.isArray(target) ? { ...target } : {}
  for (const [k, v] of Object.entries(source)) {
    if (v === undefined) continue
    if (Array.isArray(v)) {
      out[k] = structuredClone(v)
    } else if (v !== null && typeof v === 'object') {
      out[k] = deepMergeConfig(out[k], v)
    } else {
      out[k] = v
    }
  }
  return out
}
