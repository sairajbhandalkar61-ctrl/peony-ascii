// Exact constants ported from the procedural peony ASCII script.

export const WIDTH = 1080;
export const HEIGHT = 1920;
export const BACKGROUND = [0, 0, 0];
export const SEED = 23;
export const VIEW_WIDTH = 1.0;

export const FRAME_WIDTH = 736.0;
export const CAMERA_CENTER = [368.0, 640.0];

// center, size, tilt, spin, shift, lean (rad), swirl (rad), inner glow
export const FLOWERS = [
  [[500, 288], 196.0, [-0.10, -0.58], 0.5, [-4.949, -1.608], -0.02506, 4.5696, 0.0394],
  [[207, 556], 180.0, [-0.42, -0.50], 2.1, [1.884, 3.973], 0.02329, 6.2696, -0.1386],
  [[528, 792], 206.0, [0.08, -0.16], 3.6, [3.047, -2.404], 0.00154, 1.6864, 0.0759],
];

export const PETAL_LAYERS = [
  [1.00, 7, 64, 108],
  [0.86, 7, 52, 92],
  [0.70, 8, 40, 74],
  [0.54, 8, 30, 54],
  [0.38, 7, 21, 32],
  [0.22, 6, 13, 8],
  [0.08, 4, 6, -18],
];

export const PETAL_WIDTH = 0.47;
export const PETAL_RUFFLE = 0.058;
export const PETAL_CUP = 0.16;
export const PETAL_STRAY = [0.24, 0.13, 13.0];
export const PETAL_YAW = 0.62;
export const PETAL_NOTCH = 0.085;
export const FOLD_SHADOW = 0.78;
export const SUPERSAMPLE = 2;

export const PETAL_LIGHT = 1.0;
export const CORE_LIGHT = 0.52;
export const RIM_WIDTH = 1.5;
export const RIM_LIGHT = 0.95;
export const RIM_FLOW = 0.55;
export const RIM_ANGLE = 1.1424;
export const VEIL_LINES = 0.10;

export const SILK = 5.0;

export const THREADS = [
  [0, [[700, 395], [735, 400], [690, 455], [640, 458], [598, 432], [575, 380]], 16, 26, 0.9, 0, 1],
  [0, [[590, 500], [625, 520], [660, 480], [600, 440], [560, 400]], 9, 34, 0.5, 0, 0],
  [0, [[600, 215], [650, 232], [690, 190], [688, 128], [655, 172], [640, 215]], 10, 20, 0.9, 1, 1],
  [0, [[480, 150], [455, 100], [420, 80], [425, 125], [440, 160]], 10, 34, 0.6, 1, 0],
  [0, [[540, 170], [560, 110], [610, 78], [585, 130], [560, 180]], 14, 44, 0.5, 0, 0],
  [0, [[400, 180], [380, 140], [410, 128], [440, 165], [500, 180], [520, 130], [508, 110]], 10, 20, 0.8, 0, 1],
  [0, [[330, 260], [300, 220], [330, 175], [385, 190], [430, 240]], 9, 18, 0.7, 0, 1],
  [0, [[325, 330], [312, 365], [345, 400], [390, 418], [402, 455], [380, 490]], 12, 22, 1.0, 1, 1],
  [0, [[380, 375], [400, 425], [440, 440], [462, 500], [455, 560]], 16, 48, 0.5, 1, 0],
  [1, [[70, 640], [20, 600], [5, 560], [60, 552], [110, 590]], 12, 24, 0.9, 0, 1],
  [1, [[120, 650], [60, 690], [5, 690], [0, 645], [45, 620], [95, 640]], 14, 22, 1.1, 1, 1],
  [1, [[60, 520], [20, 500], [45, 455], [80, 470], [95, 510]], 8, 20, 0.5, 1, 0],
  [1, [[160, 450], [165, 400], [215, 385], [235, 420], [270, 440], [290, 395], [265, 365]], 14, 24, 1.0, 1, 1],
  [1, [[250, 390], [300, 350], [330, 400], [318, 445]], 10, 26, 0.7, 0, 1],
  [1, [[330, 520], [385, 500], [402, 455], [370, 430], [345, 470]], 11, 18, 0.9, 0, 1],
  [1, [[215, 400], [230, 340], [205, 300], [180, 340]], 12, 60, 0.35, 1, 0],
  [1, [[255, 615], [320, 650], [365, 600], [410, 575], [405, 545]], 12, 18, 0.9, 0, 1],
  [2, [[390, 712], [320, 735], [240, 748], [208, 715], [230, 670], [290, 640]], 20, 30, 1.2, 1, 1],
  [2, [[370, 835], [335, 795], [305, 830], [250, 800], [190, 760], [140, 775], [150, 830], [195, 850]], 18, 26, 1.1, 1, 1],
  [2, [[345, 800], [310, 870], [255, 880], [235, 820], [185, 795], [133, 800]], 12, 20, 0.8, 0, 1],
  [2, [[395, 860], [330, 830], [322, 880], [290, 930], [300, 960]], 16, 44, 0.6, 0, 0],
  [2, [[440, 860], [410, 800], [470, 890], [440, 960]], 10, 12, 0.8, 0, 1],
  [2, [[560, 960], [585, 1025], [630, 1030], [612, 990], [660, 960]], 10, 12, 0.9, 0, 1],
  [2, [[480, 560], [430, 548], [400, 590], [420, 640], [385, 690]], 12, 20, 0.8, 0, 1],
  [2, [[500, 560], [515, 490], [490, 440], [470, 500]], 16, 66, 0.35, 1, 0],
  [2, [[690, 690], [735, 650], [715, 610], [670, 650]], 9, 18, 0.45, 0, 0],
];

export const CURLS = 18;
export const CURL_STRANDS = 11;
export const CURL_SPREAD = 38.0;
export const CURL_LIGHT = 0.75;
export const THREAD_LIGHT = 1.05;
export const THREAD_FLOW = 0.70;
export const THREAD_WAVES = 1.2;
export const THREAD_SWING = 8.0;
export const THREAD_SHIFT = [0.2727, 0.8182];
export const THREAD_FAN = 1.9;

export const STEMS = [
  [[300, 1900], [292, 1500], [305, 1260], [350, 1050], [420, 820], [455, 560], [470, 420], [496, 305]],
  [[262, 1900], [262, 1500], [285, 1260], [318, 1080], [305, 860], [245, 680], [212, 575]],
  [[318, 1900], [300, 1500], [318, 1240], [350, 1060], [400, 930], [480, 840], [525, 800]],
];
export const STEM_WIDTH = 8.0;
export const STEM_LIGHT = 0.75;

export const LEAVES = [
  [[345, 1000], [318, 1070], [285, 1150], [276, 1196], 17.0],
  [[350, 1010], [300, 930], [240, 905], [158, 912], 24.0],
  [[330, 1190], [380, 1170], [420, 1120], [478, 1080], 17.0],
];
export const LEAF_LIGHT = 0.60;

export const RISERS = 14;
export const RISER_WIDTH = 17.0;
export const RISER_LIGHT = 0.95;

export const SPARKLES = 70;
export const SPARKLE_LIGHT = 2.2;
export const SPARKLE_SIZE = [9.0, 24.0];
export const SPARKLE_WIDTH = 1.1;

export const SMOKE_LIGHT = 0.75;
export const SMOKE_REACH = 0.15;
export const SMOKE_LINES = [2, 6];
export const SMOKE_ANGLE = 4.5696;
export const HALO_LIGHT = 0.16;

export const LIGHT_STEPS = [0.0, 0.20, 0.55, 1.05, 1.80, 3.00];

export const PALETTES = {
  peony: {
    id: 'peony',
    name: 'Peony Rose',
    swatch: 'linear-gradient(135deg, #c43068, #fa6c96, #ffdcbC)',
    petalShade: [74, 12, 46],
    petalDeep: [196, 48, 104],
    petalPink: [250, 108, 150],
    petalPale: [255, 178, 200],
    petalPeach: [255, 158, 128],
    petalCream: [255, 220, 188],
    rimColor: [255, 212, 226],
    coreColor: [255, 150, 96],
    pinkThread: [[0, 0, 0], [92, 26, 56], [206, 82, 130], [250, 150, 190], [255, 208, 228], [255, 246, 250]],
    coolThread: [[0, 0, 0], [62, 48, 66], [158, 132, 160], [222, 196, 218], [246, 232, 244], [255, 252, 255]],
    stemDark: [22, 26, 14],
    stemPale: [128, 122, 70],
    leafDark: [16, 30, 22],
    leafPale: [112, 140, 104],
    smokePink: [140, 62, 96],
    smokeGrey: [128, 112, 132],
    haloColor: [150, 60, 96],
    sparkleColor: [255, 240, 248],
    bloomTint: [1.0, 0.66, 0.86],
    hudDim: [136, 108, 122],
  },
  violet: {
    id: 'violet',
    name: 'Moon Orchid',
    swatch: 'linear-gradient(135deg, #5228a8, #b078ff, #f0dcff)',
    petalShade: [28, 14, 70],
    petalDeep: [108, 52, 192],
    petalPink: [176, 116, 248],
    petalPale: [220, 190, 255],
    petalPeach: [240, 140, 210],
    petalCream: [248, 222, 255],
    rimColor: [232, 218, 255],
    coreColor: [255, 132, 210],
    pinkThread: [[0, 0, 0], [50, 26, 92], [136, 86, 214], [198, 152, 250], [232, 212, 255], [252, 248, 255]],
    coolThread: [[0, 0, 0], [42, 54, 78], [122, 148, 190], [192, 216, 242], [232, 242, 252], [252, 254, 255]],
    stemDark: [16, 24, 26],
    stemPale: [78, 124, 112],
    leafDark: [12, 24, 28],
    leafPale: [86, 138, 134],
    smokePink: [92, 62, 142],
    smokeGrey: [102, 114, 142],
    haloColor: [98, 58, 158],
    sparkleColor: [244, 240, 255],
    bloomTint: [0.80, 0.68, 1.0],
    hudDim: [120, 108, 148],
  },
  crimson: {
    id: 'crimson',
    name: 'Velvet Noir',
    swatch: 'linear-gradient(135deg, #6e081c, #dc2844, #ffb898)',
    petalShade: [54, 6, 18],
    petalDeep: [158, 20, 44],
    petalPink: [228, 56, 78],
    petalPale: [255, 148, 142],
    petalPeach: [255, 124, 82],
    petalCream: [255, 208, 174],
    rimColor: [255, 202, 196],
    coreColor: [255, 162, 82],
    pinkThread: [[0, 0, 0], [82, 16, 28], [190, 52, 72], [244, 118, 124], [255, 188, 184], [255, 244, 240]],
    coolThread: [[0, 0, 0], [66, 48, 48], [160, 132, 126], [220, 196, 188], [246, 232, 224], [255, 250, 246]],
    stemDark: [24, 22, 12],
    stemPale: [124, 104, 58],
    leafDark: [20, 26, 18],
    leafPale: [108, 118, 84],
    smokePink: [132, 42, 54],
    smokeGrey: [116, 98, 100],
    haloColor: [142, 36, 48],
    sparkleColor: [255, 238, 228],
    bloomTint: [1.0, 0.56, 0.62],
    hudDim: [138, 102, 104],
  },
  ivory: {
    id: 'ivory',
    name: 'Ivory Silk',
    swatch: 'linear-gradient(135deg, #6e645c, #d8cab8, #fffaf0)',
    petalShade: [46, 40, 38],
    petalDeep: [132, 116, 104],
    petalPink: [208, 192, 174],
    petalPale: [242, 232, 218],
    petalPeach: [238, 212, 182],
    petalCream: [255, 248, 236],
    rimColor: [255, 250, 242],
    coreColor: [255, 198, 140],
    pinkThread: [[0, 0, 0], [72, 62, 54], [168, 152, 136], [222, 210, 194], [246, 238, 228], [255, 252, 248]],
    coolThread: [[0, 0, 0], [52, 56, 62], [136, 144, 154], [202, 210, 218], [236, 240, 244], [252, 254, 255]],
    stemDark: [20, 24, 18],
    stemPale: [114, 122, 92],
    leafDark: [18, 26, 20],
    leafPale: [106, 124, 100],
    smokePink: [114, 104, 96],
    smokeGrey: [106, 110, 118],
    haloColor: [118, 106, 94],
    sparkleColor: [255, 252, 244],
    bloomTint: [1.0, 0.94, 0.86],
    hudDim: [132, 124, 118],
  },
};

export const CHAR_SIZE = 6.75;
export const LINE_HEIGHT = 0.90;
export const BOLD = true;
export const CELL_SAMPLES = [3, 5];
export const CELL_FILL = 0.58;
export const BRIGHTNESS = 1.22;
export const SHARPNESS = 0.75;
export const GLOW_TINT = 0.15;
export const EDGE_CONTRAST = 0.09;
export const EDGE_SHARE = 0.30;
export const EDGE_FILL = 0.35;
export const EDGE_LIGHT = 1.10;
export const DARKEST_LETTER = 0.030;
export const HUD_SIZE = 26;
export const HUD_MARGIN = 56;
export const USERNAME = 'diamondart.dev';
export const HUD_COLOR = [225, 225, 230];

export const BLOOM_SCALE = 4;
export const BLOOM_RADII = [2, 7, 22];
export const BLOOM_GAINS = [0.2792, 0.2792, 0.3537];
export const BLOOM_THRESHOLD = 0.28;
export const BLOOM_CEILING = 1.1;

export const SMOKE_M = 0;
export const STEM_M = 1;
export const PETAL_M = 2;
export const THREAD_M = 3;
export const SPARK_M = 4;

export const DEFAULT_WORDS = {
  [SMOKE_M]: 'mist',
  [STEM_M]: 'stem',
  [PETAL_M]: 'peonylightsilk',
  [THREAD_M]: 'light',
  [SPARK_M]: '*+\u00b7',
};

export const MATERIAL_NAMES = ['mist', 'stem', 'petal', 'thread', 'sparkle'];

export const EDGE_CHARS = "/\\|_-=()[]<>^v~'`\",.:;+*LJTYV7rjilcoxzbdpq";
export const LUMA = [0.30, 0.59, 0.11];
export const TAU = 2 * Math.PI;

export const DEFAULT_PARAMS = {
  seed: SEED,
  silk: SILK,
  palette: 'peony',
  bloom: 1.0,
  glow: 1.0,
  brightness: BRIGHTNESS,
  sharpness: SHARPNESS,
  cellFill: CELL_FILL,
  useEdges: true,
  showHud: true,
  username: USERNAME,
  words: {
    [SMOKE_M]: DEFAULT_WORDS[SMOKE_M],
    [STEM_M]: DEFAULT_WORDS[STEM_M],
    [PETAL_M]: DEFAULT_WORDS[PETAL_M],
    [THREAD_M]: DEFAULT_WORDS[THREAD_M],
    [SPARK_M]: DEFAULT_WORDS[SPARK_M],
  },
};
