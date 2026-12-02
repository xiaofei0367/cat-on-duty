import { PetBreedId, PetStage, ToyType } from '../types/catOnDuty';

export const V6_CELL_W = 112; // 28pt @4x
export const V6_CELL_H = 72;  // 18pt @4x
export const V6_CELL_LOGICAL_W = 28;
export const V6_CELL_LOGICAL_H = 18;

export const V6_TOY_CELL_SIZE = 48; // 12pt @4x

export const V6_TOY_ATLAS_PATHS = {
  color: './sprites/v6/toys_color@4x.png',
  mono: './sprites/v6/toys_mono@4x.png',
} as const;

export const V6_TOY_COL: Partial<Record<ToyType, number>> = {
  yarn: 0,
  fish: 1,
  butterfly: 2,
  paperplane: 3,
};

export interface V6EyeAnchor {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  area: number;
}

export interface V6FrameMeta {
  bbox: [number, number, number, number];
  eyes: V6EyeAnchor[];
}

export interface V6StageAtlasMeta {
  sit: V6FrameMeta;
  sleep: V6FrameMeta;
  run: V6FrameMeta[];
  stretch: V6FrameMeta[];
}

export const V6_ATLAS_PATHS: Record<PetStage, string> = {
  1: './sprites/v6/stage1_kitten@4x.png',
  2: './sprites/v6/stage2_standard@4x.png',
  3: './sprites/v6/stage3_chubby@4x.png',
};

export const V6_COLOR_ATLAS_PATHS: Partial<Record<PetBreedId, Record<PetStage, string>>> = {
  tuxedo: {
    1: './sprites/v6/tuxedo_stage1@4x.png',
    2: './sprites/v6/tuxedo_stage2@4x.png',
    3: './sprites/v6/tuxedo_stage3@4x.png',
  },
  calico: {
    1: './sprites/v6/calico_stage1@4x.png',
    2: './sprites/v6/calico_stage2@4x.png',
    3: './sprites/v6/calico_stage3@4x.png',
  },
};

export const V6_ATLAS_META: Record<PetStage, V6StageAtlasMeta> = {
  "1": {
    "sit": {
      "bbox": [
        36,
        15,
        75,
        66
      ],
      "eyes": [
        {
          "cx": 46.67,
          "cy": 36.98,
          "rx": 3.5,
          "ry": 3.5,
          "area": 40
        },
        {
          "cx": 64.41,
          "cy": 37.0,
          "rx": 3.5,
          "ry": 3.5,
          "area": 39
        }
      ]
    },
    "sleep": {
      "bbox": [
        25,
        28,
        85,
        66
      ],
      "eyes": [
        {
          "cx": 37.6,
          "cy": 52.6,
          "rx": 2.0,
          "ry": 1.0,
          "area": 5
        },
        {
          "cx": 49.5,
          "cy": 49.0,
          "rx": 2.0,
          "ry": 0.5,
          "area": 4
        }
      ]
    },
    "run": [
      {
        "bbox": [
          34,
          21,
          77,
          65
        ],
        "eyes": [
          {
            "cx": 72.5,
            "cy": 33.5,
            "rx": 1.0,
            "ry": 1.0,
            "area": 4
          }
        ]
      },
      {
        "bbox": [
          32,
          15,
          78,
          55
        ],
        "eyes": [
          {
            "cx": 72.5,
            "cy": 27.5,
            "rx": 1.0,
            "ry": 1.0,
            "area": 4
          }
        ]
      },
      {
        "bbox": [
          35,
          22,
          75,
          64
        ],
        "eyes": [
          {
            "cx": 70.5,
            "cy": 47.5,
            "rx": 1.0,
            "ry": 1.0,
            "area": 4
          }
        ]
      },
      {
        "bbox": [
          35,
          34,
          74,
          65
        ],
        "eyes": [
          {
            "cx": 70.5,
            "cy": 48.5,
            "rx": 1.0,
            "ry": 1.0,
            "area": 4
          }
        ]
      },
      {
        "bbox": [
          33,
          29,
          77,
          65
        ],
        "eyes": []
      },
      {
        "bbox": [
          34,
          18,
          77,
          65
        ],
        "eyes": [
          {
            "cx": 70.33,
            "cy": 29.67,
            "rx": 1.0,
            "ry": 1.0,
            "area": 3
          }
        ]
      }
    ],
    "stretch": [
      {
        "bbox": [
          34,
          20,
          77,
          65
        ],
        "eyes": [
          {
            "cx": 70.5,
            "cy": 36.0,
            "rx": 1.0,
            "ry": 1.5,
            "area": 6
          }
        ]
      },
      {
        "bbox": [
          30,
          29,
          80,
          65
        ],
        "eyes": [
          {
            "cx": 74.5,
            "cy": 49.0,
            "rx": 1.0,
            "ry": 1.5,
            "area": 6
          }
        ]
      },
      {
        "bbox": [
          33,
          25,
          77,
          65
        ],
        "eyes": []
      },
      {
        "bbox": [
          31,
          21,
          79,
          65
        ],
        "eyes": [
          {
            "cx": 67.0,
            "cy": 50.0,
            "rx": 1.5,
            "ry": 0.5,
            "area": 3
          }
        ]
      },
      {
        "bbox": [
          31,
          26,
          80,
          65
        ],
        "eyes": [
          {
            "cx": 74.67,
            "cy": 44.67,
            "rx": 1.0,
            "ry": 1.0,
            "area": 3
          }
        ]
      },
      {
        "bbox": [
          34,
          21,
          76,
          65
        ],
        "eyes": [
          {
            "cx": 69.67,
            "cy": 37.5,
            "rx": 1.0,
            "ry": 2.0,
            "area": 6
          }
        ]
      }
    ]
  },
  "2": {
    "sit": {
      "bbox": [
        34,
        5,
        76,
        66
      ],
      "eyes": [
        {
          "cx": 45.0,
          "cy": 17.71,
          "rx": 1.5,
          "ry": 1.5,
          "area": 7
        },
        {
          "cx": 53.17,
          "cy": 17.83,
          "rx": 1.5,
          "ry": 1.5,
          "area": 6
        }
      ]
    },
    "sleep": {
      "bbox": [
        15,
        21,
        95,
        66
      ],
      "eyes": [
        {
          "cx": 44.94,
          "cy": 51.88,
          "rx": 4.5,
          "ry": 3.5,
          "area": 16
        },
        {
          "cx": 55.72,
          "cy": 56.0,
          "rx": 6.5,
          "ry": 2.5,
          "area": 18
        }
      ]
    },
    "run": [
      {
        "bbox": [
          8,
          23,
          102,
          58
        ],
        "eyes": []
      },
      {
        "bbox": [
          16,
          18,
          94,
          66
        ],
        "eyes": []
      },
      {
        "bbox": [
          18,
          23,
          93,
          66
        ],
        "eyes": []
      },
      {
        "bbox": [
          28,
          22,
          83,
          60
        ],
        "eyes": []
      },
      {
        "bbox": [
          21,
          16,
          90,
          66
        ],
        "eyes": []
      },
      {
        "bbox": [
          16,
          13,
          94,
          66
        ],
        "eyes": []
      }
    ],
    "stretch": [
      {
        "bbox": [
          23,
          22,
          87,
          65
        ],
        "eyes": [
          {
            "cx": 82.67,
            "cy": 30.33,
            "rx": 1.0,
            "ry": 1.0,
            "area": 3
          }
        ]
      },
      {
        "bbox": [
          20,
          32,
          91,
          65
        ],
        "eyes": []
      },
      {
        "bbox": [
          25,
          8,
          86,
          65
        ],
        "eyes": []
      },
      {
        "bbox": [
          24,
          8,
          87,
          65
        ],
        "eyes": []
      },
      {
        "bbox": [
          26,
          24,
          85,
          65
        ],
        "eyes": []
      },
      {
        "bbox": [
          24,
          22,
          87,
          65
        ],
        "eyes": [
          {
            "cx": 82.5,
            "cy": 30.5,
            "rx": 1.0,
            "ry": 1.0,
            "area": 4
          }
        ]
      }
    ]
  },
  "3": {
    "sit": {
      "bbox": [
        24,
        4,
        87,
        66
      ],
      "eyes": [
        {
          "cx": 43.11,
          "cy": 19.72,
          "rx": 2.5,
          "ry": 2.5,
          "area": 18
        },
        {
          "cx": 57.89,
          "cy": 19.72,
          "rx": 2.5,
          "ry": 2.5,
          "area": 18
        }
      ]
    },
    "sleep": {
      "bbox": [
        14,
        11,
        97,
        66
      ],
      "eyes": [
        {
          "cx": 38.68,
          "cy": 54.68,
          "rx": 7.0,
          "ry": 3.0,
          "area": 19
        },
        {
          "cx": 49.96,
          "cy": 41.36,
          "rx": 2.0,
          "ry": 8.5,
          "area": 25
        }
      ]
    },
    "run": [
      {
        "bbox": [
          25,
          18,
          86,
          65
        ],
        "eyes": [
          {
            "cx": 79.6,
            "cy": 32.8,
            "rx": 1.0,
            "ry": 1.5,
            "area": 5
          }
        ]
      },
      {
        "bbox": [
          26,
          18,
          85,
          65
        ],
        "eyes": [
          {
            "cx": 79.4,
            "cy": 36.2,
            "rx": 1.0,
            "ry": 1.5,
            "area": 5
          }
        ]
      },
      {
        "bbox": [
          26,
          18,
          85,
          65
        ],
        "eyes": [
          {
            "cx": 79.25,
            "cy": 33.0,
            "rx": 1.0,
            "ry": 1.5,
            "area": 4
          }
        ]
      },
      {
        "bbox": [
          26,
          18,
          85,
          65
        ],
        "eyes": [
          {
            "cx": 79.0,
            "cy": 33.0,
            "rx": 1.5,
            "ry": 1.5,
            "area": 5
          }
        ]
      },
      {
        "bbox": [
          26,
          16,
          84,
          65
        ],
        "eyes": [
          {
            "cx": 78.25,
            "cy": 32.0,
            "rx": 1.0,
            "ry": 1.5,
            "area": 4
          }
        ]
      },
      {
        "bbox": [
          26,
          18,
          84,
          65
        ],
        "eyes": [
          {
            "cx": 78.4,
            "cy": 32.8,
            "rx": 1.0,
            "ry": 1.5,
            "area": 5
          }
        ]
      }
    ],
    "stretch": [
      {
        "bbox": [
          25,
          22,
          85,
          65
        ],
        "eyes": [
          {
            "cx": 73.67,
            "cy": 33.33,
            "rx": 1.0,
            "ry": 1.0,
            "area": 3
          }
        ]
      },
      {
        "bbox": [
          26,
          22,
          85,
          65
        ],
        "eyes": [
          {
            "cx": 74.5,
            "cy": 39.5,
            "rx": 1.0,
            "ry": 1.0,
            "area": 4
          },
          {
            "cx": 82.33,
            "cy": 39.33,
            "rx": 1.0,
            "ry": 1.0,
            "area": 3
          }
        ]
      },
      {
        "bbox": [
          26,
          8,
          84,
          65
        ],
        "eyes": [
          {
            "cx": 67.67,
            "cy": 48.33,
            "rx": 1.0,
            "ry": 1.0,
            "area": 3
          }
        ]
      },
      {
        "bbox": [
          25,
          13,
          86,
          65
        ],
        "eyes": [
          {
            "cx": 67.0,
            "cy": 51.0,
            "rx": 1.5,
            "ry": 0.5,
            "area": 3
          }
        ]
      },
      {
        "bbox": [
          26,
          13,
          85,
          65
        ],
        "eyes": []
      },
      {
        "bbox": [
          25,
          22,
          85,
          65
        ],
        "eyes": [
          {
            "cx": 73.5,
            "cy": 33.5,
            "rx": 1.0,
            "ry": 1.0,
            "area": 4
          },
          {
            "cx": 81.5,
            "cy": 32.5,
            "rx": 1.0,
            "ry": 1.0,
            "area": 4
          }
        ]
      }
    ]
  }
};
