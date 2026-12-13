/*
 * 100 handcrafted shifts extracted verbatim from Gaming/border-desk.js.
 * The legacy LEVELS array is the source of truth for the writing, the rules
 * and the cases; this file is regenerated from it, never edited by hand.
 */
import type { BorderDeskLevel } from "./logic";

export const LEGACY_LEVELS: readonly BorderDeskLevel[] = [
  {
    "today": "01.01.84",
    "ruleIds": [
      "have_passport",
      "name_match"
    ],
    "timeLimit": 64,
    "pay": 6,
    "expenses": 16,
    "cases": [
      {
        "person": {
          "face": 771890
        },
        "docs": {
          "passport": {
            "name": "Miko Quinn",
            "id": "P-1867",
            "nation": "Arstotzka",
            "dob": "15.04.45",
            "exp": "01.11.84",
            "face": 771890
          },
          "permit": {
            "name": "Miko Quinn",
            "id": "I-1195",
            "purpose": "Kunjungan",
            "duration": "5",
            "exp": "05.12.84"
          }
        }
      },
      {
        "person": {
          "face": 302821
        },
        "docs": {
          "passport": {
            "name": "Ena Umar",
            "id": "P-1883",
            "nation": "Arstotzka",
            "dob": "03.05.72",
            "exp": "01.08.84",
            "face": 302821
          },
          "permit": {
            "name": "Ena Umar",
            "id": "I-1785",
            "purpose": "Studi",
            "duration": "8",
            "exp": "05.09.84"
          }
        }
      },
      {
        "person": {
          "face": 307893
        },
        "docs": {
          "passport": {
            "name": "Sari Tarn",
            "id": "P-1071",
            "nation": "Republia",
            "dob": "28.03.55",
            "exp": "03.11.84",
            "face": 307893
          },
          "workcard": {
            "name": "Yani Kern",
            "id": "W-1100",
            "field": "Manufaktur",
            "employer": "CivicLab",
            "exp": "04.02.84",
            "face": 307893
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "workcard",
          "field": "name",
          "reason": "Nama di Kartu Kerja tidak cocok."
        }
      }
    ]
  },
  {
    "today": "02.01.84",
    "ruleIds": [
      "have_passport",
      "name_match"
    ],
    "timeLimit": 63,
    "pay": 6,
    "expenses": 17,
    "cases": [
      {
        "person": {
          "face": 744890
        },
        "docs": {
          "passport": {
            "name": "Uma Jaro",
            "id": "P-1666",
            "nation": "Kolechia",
            "dob": "12.07.58",
            "exp": "02.03.84",
            "face": 744890
          }
        }
      },
      {
        "person": {
          "face": 9693
        },
        "docs": {
          "passport": {
            "name": "Yani Radu",
            "id": "P-1272",
            "nation": "United Fed",
            "dob": "20.12.44",
            "exp": "05.10.84",
            "face": 9693
          },
          "permit": {
            "name": "Uma Brun",
            "id": "I-1826",
            "purpose": "Kunjungan",
            "duration": "3",
            "exp": "05.08.84"
          },
          "workcard": {
            "name": "Yani Radu",
            "id": "W-1214",
            "field": "Logistik",
            "employer": "UnionMek",
            "exp": "02.02.84",
            "face": 9693
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 747915
        },
        "docs": {
          "passport": {
            "name": "Bela Fenn",
            "id": "P-1408",
            "nation": "United Fed",
            "dob": "22.07.46",
            "exp": "07.06.84",
            "face": 747915
          },
          "workcard": {
            "name": "Bela Fenn",
            "id": "W-1753",
            "field": "Logistik",
            "employer": "CivicLab",
            "exp": "05.07.84",
            "face": 747915
          }
        }
      }
    ]
  },
  {
    "today": "03.01.84",
    "ruleIds": [
      "have_passport",
      "name_match"
    ],
    "timeLimit": 62,
    "pay": 6,
    "expenses": 15,
    "cases": [
      {
        "person": {
          "face": 683765
        },
        "docs": {
          "passport": {
            "name": "Rani Tarn",
            "id": "P-1749",
            "nation": "Antegria",
            "dob": "22.10.63",
            "exp": "08.05.84",
            "face": 683765
          },
          "permit": {
            "name": "Rani Tarn",
            "id": "I-1536",
            "purpose": "Keluarga",
            "duration": "6",
            "exp": "04.06.84"
          },
          "workcard": {
            "name": "Rani Tarn",
            "id": "W-1295",
            "field": "Pertanian",
            "employer": "HarborCo",
            "exp": "06.03.84",
            "face": 683765
          }
        }
      },
      {
        "person": {
          "face": 389815
        },
        "docs": {
          "passport": {
            "name": "Ari Lorn",
            "id": "P-1591",
            "nation": "Antegria",
            "dob": "10.12.74",
            "exp": "03.12.84",
            "face": 389815
          },
          "workcard": {
            "name": "Ari Lorn",
            "id": "W-1420",
            "field": "Konstruksi",
            "employer": "CivicLab",
            "exp": "07.08.84",
            "face": 389815
          }
        }
      },
      {
        "person": {
          "face": 896601
        },
        "docs": {
          "passport": {
            "name": "Lina Ivan",
            "id": "P-1474",
            "nation": "United Fed",
            "dob": "19.09.40",
            "exp": "07.02.84",
            "face": 896601
          },
          "permit": {
            "name": "Faro Radu",
            "id": "I-1285",
            "purpose": "Kerja",
            "duration": "8",
            "exp": "08.07.84"
          },
          "workcard": {
            "name": "Lina Ivan",
            "id": "W-1721",
            "field": "Pertanian",
            "employer": "UnionMek",
            "exp": "03.10.84",
            "face": 896601
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      }
    ]
  },
  {
    "today": "04.01.84",
    "ruleIds": [
      "have_passport",
      "name_match"
    ],
    "timeLimit": 61,
    "pay": 6,
    "expenses": 16,
    "cases": [
      {
        "person": {
          "face": 121478
        },
        "docs": {
          "passport": {
            "name": "Gita Brun",
            "id": "P-1152",
            "nation": "United Fed",
            "dob": "10.08.41",
            "exp": "09.07.84",
            "face": 121478
          }
        }
      },
      {
        "person": {
          "face": 4639
        },
        "docs": {
          "passport": {
            "name": "Dima Jaro",
            "id": "P-1417",
            "nation": "Obristan",
            "dob": "10.01.69",
            "exp": "04.02.84",
            "face": 4639
          },
          "permit": {
            "name": "Dima Jaro",
            "id": "I-1277",
            "purpose": "Kerja",
            "duration": "12",
            "exp": "08.10.84"
          },
          "workcard": {
            "name": "Dima Jaro",
            "id": "W-1639",
            "field": "Kebersihan",
            "employer": "CivicLab",
            "exp": "04.03.84",
            "face": 4639
          }
        }
      },
      {
        "person": {
          "face": 111057
        },
        "docs": {
          "passport": {
            "name": "Nora Lorn",
            "id": "P-1094",
            "nation": "Impor",
            "dob": "06.10.44",
            "exp": "08.04.84",
            "face": 111057
          }
        }
      }
    ]
  },
  {
    "today": "05.01.84",
    "ruleIds": [
      "have_passport",
      "name_match"
    ],
    "timeLimit": 65,
    "pay": 6,
    "expenses": 17,
    "cases": [
      {
        "person": {
          "face": 585118
        },
        "docs": {
          "passport": {
            "name": "Yani Costa",
            "id": "P-1877",
            "nation": "Kolechia",
            "dob": "13.10.42",
            "exp": "07.05.84",
            "face": 585118
          },
          "workcard": {
            "name": "Yani Costa",
            "id": "W-1598",
            "field": "Kebersihan",
            "employer": "UnionMek",
            "exp": "09.01.85",
            "face": 585118
          }
        }
      },
      {
        "person": {
          "face": 403165
        },
        "docs": {
          "passport": {
            "name": "Caro Tarn",
            "id": "P-1480",
            "nation": "Antegria",
            "dob": "19.07.60",
            "exp": "10.12.84",
            "face": 403165
          },
          "workcard": {
            "name": "Caro Tarn",
            "id": "W-1065",
            "field": "Dapur",
            "employer": "BrevCorp",
            "exp": "06.09.84",
            "face": 403165
          }
        }
      },
      {
        "person": {
          "face": 949006
        },
        "docs": {
          "passport": {
            "name": "Vera Costa",
            "id": "P-1811",
            "nation": "Arstotzka",
            "dob": "20.01.53",
            "exp": "10.11.84",
            "face": 949006
          },
          "permit": {
            "name": "Dima Radu",
            "id": "I-1763",
            "purpose": "Transit",
            "duration": "7",
            "exp": "07.05.84"
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      }
    ]
  },
  {
    "today": "06.01.84",
    "ruleIds": [
      "have_passport",
      "name_match"
    ],
    "timeLimit": 64,
    "pay": 6,
    "expenses": 15,
    "cases": [
      {
        "person": {
          "face": 940867
        },
        "docs": {
          "passport": {
            "name": "Kira Dorin",
            "id": "P-1691",
            "nation": "Arstotzka",
            "dob": "04.10.55",
            "exp": "10.01.85",
            "face": 940867
          }
        }
      },
      {
        "person": {
          "face": 59570
        },
        "docs": {
          "passport": {
            "name": "Zaki Voss",
            "id": "P-1875",
            "nation": "United Fed",
            "dob": "02.04.70",
            "exp": "08.09.84",
            "face": 59570
          },
          "workcard": {
            "name": "Zaki Voss",
            "id": "W-1101",
            "field": "Kebersihan",
            "employer": "BrevCorp",
            "exp": "11.05.84",
            "face": 59570
          }
        }
      },
      {
        "person": {
          "face": 346403
        },
        "docs": {},
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      }
    ]
  },
  {
    "today": "07.01.84",
    "ruleIds": [
      "have_passport",
      "name_match"
    ],
    "timeLimit": 63,
    "pay": 6,
    "expenses": 16,
    "cases": [
      {
        "person": {
          "face": 482227
        },
        "docs": {
          "passport": {
            "name": "Rani Fenn",
            "id": "P-1873",
            "nation": "Republia",
            "dob": "24.02.48",
            "exp": "08.08.84",
            "face": 482227
          },
          "permit": {
            "name": "Rani Fenn",
            "id": "I-1591",
            "purpose": "Studi",
            "duration": "6",
            "exp": "08.11.84"
          }
        }
      },
      {
        "person": {
          "face": 121228
        },
        "docs": {
          "passport": {
            "name": "Faro Kern",
            "id": "P-1427",
            "nation": "Arstotzka",
            "dob": "07.09.60",
            "exp": "10.03.84",
            "face": 121228
          },
          "permit": {
            "name": "Faro Kern",
            "id": "I-1814",
            "purpose": "Kerja",
            "duration": "10",
            "exp": "09.05.84"
          },
          "workcard": {
            "name": "Faro Kern",
            "id": "W-1506",
            "field": "Logistik",
            "employer": "NordWorks",
            "exp": "07.09.84",
            "face": 121228
          }
        }
      },
      {
        "person": {
          "face": 844135
        },
        "docs": {
          "passport": {
            "name": "Putu Jaro",
            "id": "P-1218",
            "nation": "Republia",
            "dob": "10.11.58",
            "exp": "09.11.84",
            "face": 844135
          },
          "permit": {
            "name": "Gita Umar",
            "id": "I-1146",
            "purpose": "Transit",
            "duration": "3",
            "exp": "12.03.84"
          },
          "workcard": {
            "name": "Putu Jaro",
            "id": "W-1267",
            "field": "Manufaktur",
            "employer": "HarborCo",
            "exp": "09.07.84",
            "face": 844135
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      }
    ]
  },
  {
    "today": "08.01.84",
    "ruleIds": [
      "have_passport",
      "name_match"
    ],
    "timeLimit": 62,
    "pay": 6,
    "expenses": 17,
    "cases": [
      {
        "person": {
          "face": 141109
        },
        "docs": {
          "passport": {
            "name": "Yani Ivan",
            "id": "P-1676",
            "nation": "United Fed",
            "dob": "13.01.61",
            "exp": "11.07.84",
            "face": 141109
          },
          "permit": {
            "name": "Yani Ivan",
            "id": "I-1622",
            "purpose": "Studi",
            "duration": "3",
            "exp": "12.09.84"
          }
        }
      },
      {
        "person": {
          "face": 492333
        },
        "docs": {
          "passport": {
            "name": "Caro Radu",
            "id": "P-1220",
            "nation": "Impor",
            "dob": "18.06.75",
            "exp": "10.09.84",
            "face": 492333
          },
          "permit": {
            "name": "Caro Radu",
            "id": "I-1911",
            "purpose": "Studi",
            "duration": "4",
            "exp": "13.07.84"
          }
        }
      },
      {
        "person": {
          "face": 700691
        },
        "docs": {
          "passport": {
            "name": "Gita Lorn",
            "id": "P-1727",
            "nation": "Republia",
            "dob": "08.01.55",
            "exp": "10.09.84",
            "face": 700691
          },
          "permit": {
            "name": "Putu Quinn",
            "id": "I-1770",
            "purpose": "Keluarga",
            "duration": "9",
            "exp": "11.01.85"
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      }
    ]
  },
  {
    "today": "09.01.84",
    "ruleIds": [
      "have_passport",
      "name_match"
    ],
    "timeLimit": 61,
    "pay": 6,
    "expenses": 15,
    "cases": [
      {
        "person": {
          "face": 124770
        },
        "docs": {
          "passport": {
            "name": "Sari Pavel",
            "id": "P-1759",
            "nation": "Obristan",
            "dob": "02.04.69",
            "exp": "12.07.84",
            "face": 124770
          },
          "permit": {
            "name": "Sari Pavel",
            "id": "I-1666",
            "purpose": "Studi",
            "duration": "11",
            "exp": "10.01.85"
          }
        }
      },
      {
        "person": {
          "face": 408040
        },
        "docs": {
          "passport": {
            "name": "Kira Sato",
            "id": "P-1684",
            "nation": "Arstotzka",
            "dob": "21.02.47",
            "exp": "12.10.84",
            "face": 408040
          }
        }
      },
      {
        "person": {
          "face": 167687
        },
        "docs": {
          "passport": {
            "name": "Ira Hale",
            "id": "P-1298",
            "nation": "Republia",
            "dob": "18.08.67",
            "exp": "10.02.84",
            "face": 167687
          },
          "permit": {
            "name": "Hadi Dorin",
            "id": "I-1894",
            "purpose": "Kunjungan",
            "duration": "13",
            "exp": "09.06.84"
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      }
    ]
  },
  {
    "today": "10.01.84",
    "ruleIds": [
      "have_passport",
      "name_match"
    ],
    "timeLimit": 65,
    "pay": 6,
    "expenses": 16,
    "cases": [
      {
        "person": {
          "face": 385656
        },
        "docs": {
          "passport": {
            "name": "Miko Hale",
            "id": "P-1699",
            "nation": "Republia",
            "dob": "24.10.50",
            "exp": "14.06.84",
            "face": 385656
          },
          "permit": {
            "name": "Miko Hale",
            "id": "I-1512",
            "purpose": "Keluarga",
            "duration": "7",
            "exp": "15.07.84"
          }
        }
      },
      {
        "person": {
          "face": 159334
        },
        "docs": {
          "passport": {
            "name": "Tono Hale",
            "id": "P-1796",
            "nation": "Antegria",
            "dob": "16.04.46",
            "exp": "12.08.84",
            "face": 159334
          }
        }
      },
      {
        "person": {
          "face": 593355
        },
        "docs": {
          "passport": {
            "name": "Ari Umar",
            "id": "P-1614",
            "nation": "Kolechia",
            "dob": "04.10.40",
            "exp": "14.05.84",
            "face": 593355
          },
          "workcard": {
            "name": "Bela Brun",
            "id": "W-1274",
            "field": "Kebersihan",
            "employer": "CivicLab",
            "exp": "10.02.84",
            "face": 593355
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "workcard",
          "field": "name",
          "reason": "Nama di Kartu Kerja tidak cocok."
        }
      }
    ]
  },
  {
    "today": "11.01.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match"
    ],
    "timeLimit": 59,
    "pay": 6,
    "expenses": 20,
    "cases": [
      {
        "person": {
          "face": 790070
        },
        "docs": {
          "passport": {
            "name": "Kira Ivan",
            "id": "P-1827",
            "nation": "Republia",
            "dob": "09.06.67",
            "exp": "14.05.84",
            "face": 790070
          },
          "permit": {
            "name": "Kira Ivan",
            "id": "I-1510",
            "purpose": "Kerja",
            "duration": "6",
            "exp": "11.02.84"
          },
          "workcard": {
            "name": "Kira Ivan",
            "id": "W-1359",
            "field": "Kebersihan",
            "employer": "BrevCorp",
            "exp": "16.02.84",
            "face": 790070
          }
        }
      },
      {
        "person": {
          "face": 205943
        },
        "docs": {
          "permit": {
            "name": "Uma Dorin",
            "id": "I-1409",
            "purpose": "Keluarga",
            "duration": "10",
            "exp": "11.01.85"
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 727216
        },
        "docs": {
          "passport": {
            "name": "Ira Nadi",
            "id": "P-1528",
            "nation": "United Fed",
            "dob": "05.01.73",
            "exp": "12.11.84",
            "face": 727216
          },
          "permit": {
            "name": "Ira Nadi",
            "id": "I-1429",
            "purpose": "Keluarga",
            "duration": "14",
            "exp": "14.08.84"
          }
        }
      },
      {
        "person": {
          "face": 608918
        },
        "docs": {
          "passport": {
            "name": "Dima Brun",
            "id": "P-1850",
            "nation": "Arstotzka",
            "dob": "15.04.64",
            "exp": "11.05.84",
            "face": 608918
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      }
    ]
  },
  {
    "today": "12.01.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match"
    ],
    "timeLimit": 58,
    "pay": 6,
    "expenses": 18,
    "cases": [
      {
        "person": {
          "face": 696418
        },
        "docs": {
          "passport": {
            "name": "Kira Marek",
            "id": "P-1380",
            "nation": "United Fed",
            "dob": "21.10.56",
            "exp": "17.10.84",
            "face": 696418
          },
          "permit": {
            "name": "Kira Marek",
            "id": "I-1893",
            "purpose": "Transit",
            "duration": "3",
            "exp": "17.03.84"
          }
        }
      },
      {
        "person": {
          "face": 608355
        },
        "docs": {
          "passport": {
            "name": "Faro Erik",
            "id": "P-1856",
            "nation": "Antegria",
            "dob": "10.10.59",
            "exp": "17.09.84",
            "face": 608355
          },
          "workcard": {
            "name": "Faro Erik",
            "id": "W-1670",
            "field": "Manufaktur",
            "employer": "BrevCorp",
            "exp": "15.06.84",
            "face": 608355
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 924170
        },
        "docs": {
          "passport": {
            "name": "Yani Voss",
            "id": "P-1941",
            "nation": "Impor",
            "dob": "08.11.46",
            "exp": "12.09.84",
            "face": 924170
          },
          "permit": {
            "name": "Yani Voss",
            "id": "I-1216",
            "purpose": "Transit",
            "duration": "5",
            "exp": "16.04.84"
          }
        }
      },
      {
        "person": {
          "face": 19916
        },
        "docs": {
          "passport": {
            "name": "Dima Costa",
            "id": "P-1743",
            "nation": "Antegria",
            "dob": "07.05.74",
            "exp": "16.10.84",
            "face": 19916
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      }
    ]
  },
  {
    "today": "13.01.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match"
    ],
    "timeLimit": 57,
    "pay": 6,
    "expenses": 19,
    "cases": [
      {
        "person": {
          "face": 51163
        },
        "docs": {
          "passport": {
            "name": "Caro Marek",
            "id": "P-1216",
            "nation": "Obristan",
            "dob": "01.09.54",
            "exp": "18.08.84",
            "face": 51163
          },
          "permit": {
            "name": "Caro Marek",
            "id": "I-1254",
            "purpose": "Transit",
            "duration": "4",
            "exp": "13.01.85"
          }
        }
      },
      {
        "person": {
          "face": 736994
        },
        "docs": {
          "passport": {
            "name": "Bela Erik",
            "id": "P-1144",
            "nation": "Antegria",
            "dob": "20.08.59",
            "exp": "17.05.84",
            "face": 736994
          },
          "permit": {
            "name": "Bela Erik",
            "id": "I-1520",
            "purpose": "Kerja",
            "duration": "6",
            "exp": "18.07.84"
          },
          "workcard": {
            "name": "Bela Erik",
            "id": "W-1884",
            "field": "Dapur",
            "employer": "HarborCo",
            "exp": "13.04.84",
            "face": 736994
          }
        }
      },
      {
        "person": {
          "face": 489171
        },
        "docs": {
          "passport": {
            "name": "Omar Voss",
            "id": "P-1125",
            "nation": "Kolechia",
            "dob": "23.05.59",
            "exp": "17.11.84",
            "face": 489171
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 167035
        },
        "docs": {
          "passport": {
            "name": "Faro Marek",
            "id": "P-1895",
            "nation": "Republia",
            "dob": "27.11.74",
            "exp": "17.05.84",
            "face": 167035
          },
          "workcard": {
            "name": "Faro Marek",
            "id": "W-1645",
            "field": "Konstruksi",
            "employer": "NordWorks",
            "exp": "13.01.85",
            "face": 167035
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      }
    ]
  },
  {
    "today": "14.01.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match"
    ],
    "timeLimit": 56,
    "pay": 6,
    "expenses": 20,
    "cases": [
      {
        "person": {
          "face": 939562
        },
        "docs": {
          "passport": {
            "name": "Zaki Lorn",
            "id": "P-1427",
            "nation": "Obristan",
            "dob": "19.03.64",
            "exp": "15.09.84",
            "face": 939562
          },
          "permit": {
            "name": "Zaki Lorn",
            "id": "I-1321",
            "purpose": "Transit",
            "duration": "10",
            "exp": "18.12.84"
          }
        }
      },
      {
        "person": {
          "face": 180137
        },
        "docs": {
          "passport": {
            "name": "Yani Costa",
            "id": "P-1637",
            "nation": "Antegria",
            "dob": "13.09.49",
            "exp": "16.11.84",
            "face": 180137
          },
          "permit": {
            "name": "Zaki Voss",
            "id": "I-1711",
            "purpose": "Kerja",
            "duration": "10",
            "exp": "15.04.84"
          },
          "workcard": {
            "name": "Yani Costa",
            "id": "W-1757",
            "field": "Pertanian",
            "employer": "CivicLab",
            "exp": "17.01.85",
            "face": 180137
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 855497
        },
        "docs": {
          "permit": {
            "name": "Tono Yuri",
            "id": "I-1186",
            "purpose": "Keluarga",
            "duration": "7",
            "exp": "14.11.84"
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 489090
        },
        "docs": {
          "permit": {
            "name": "Rani Kern",
            "id": "I-2023",
            "purpose": "Studi",
            "duration": "12",
            "exp": "16.02.84"
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      }
    ]
  },
  {
    "today": "15.01.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match"
    ],
    "timeLimit": 60,
    "pay": 6,
    "expenses": 18,
    "cases": [
      {
        "person": {
          "face": 123794
        },
        "docs": {
          "passport": {
            "name": "Joko Dorin",
            "id": "P-1922",
            "nation": "Obristan",
            "dob": "13.05.51",
            "exp": "16.05.84",
            "face": 123794
          },
          "permit": {
            "name": "Joko Dorin",
            "id": "I-1540",
            "purpose": "Kerja",
            "duration": "4",
            "exp": "18.04.84"
          },
          "workcard": {
            "name": "Joko Dorin",
            "id": "W-1382",
            "field": "Dapur",
            "employer": "UnionMek",
            "exp": "16.07.84",
            "face": 123794
          }
        }
      },
      {
        "person": {
          "face": 871975
        },
        "docs": {
          "permit": {
            "name": "Rani Fenn",
            "id": "I-1761",
            "purpose": "Keluarga",
            "duration": "9",
            "exp": "19.09.84"
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 158009
        },
        "docs": {
          "permit": {
            "name": "Rani Adler",
            "id": "I-1770",
            "purpose": "Keluarga",
            "duration": "6",
            "exp": "19.07.84"
          },
          "workcard": {
            "name": "Rani Adler",
            "id": "W-1378",
            "field": "Logistik",
            "employer": "UnionMek",
            "exp": "19.02.84",
            "face": 158009
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 842452
        },
        "docs": {
          "passport": {
            "name": "Wati Lorn",
            "id": "P-1502",
            "nation": "Republia",
            "dob": "01.06.74",
            "exp": "18.03.84",
            "face": 842452
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      }
    ]
  },
  {
    "today": "16.01.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match"
    ],
    "timeLimit": 59,
    "pay": 6,
    "expenses": 19,
    "cases": [
      {
        "person": {
          "face": 208134
        },
        "docs": {
          "permit": {
            "name": "Joko Kern",
            "id": "I-1424",
            "purpose": "Studi",
            "duration": "9",
            "exp": "17.02.84"
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 637772
        },
        "docs": {
          "permit": {
            "name": "Joko Kern",
            "id": "I-1708",
            "purpose": "Studi",
            "duration": "9",
            "exp": "18.08.84"
          },
          "workcard": {
            "name": "Joko Kern",
            "id": "W-1953",
            "field": "Logistik",
            "employer": "NordWorks",
            "exp": "20.05.84",
            "face": 637772
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 283073
        },
        "docs": {
          "passport": {
            "name": "Ari Dorin",
            "id": "P-1713",
            "nation": "Kolechia",
            "dob": "04.07.74",
            "exp": "20.03.84",
            "face": 283073
          },
          "permit": {
            "name": "Ari Dorin",
            "id": "I-1691",
            "purpose": "Keluarga",
            "duration": "5",
            "exp": "21.02.84"
          }
        }
      },
      {
        "person": {
          "face": 65091
        },
        "docs": {
          "passport": {
            "name": "Zaki Brun",
            "id": "P-1213",
            "nation": "Impor",
            "dob": "17.04.59",
            "exp": "16.06.84",
            "face": 65091
          },
          "workcard": {
            "name": "Zaki Brun",
            "id": "W-1469",
            "field": "Manufaktur",
            "employer": "BrevCorp",
            "exp": "19.07.84",
            "face": 65091
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      }
    ]
  },
  {
    "today": "17.01.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match"
    ],
    "timeLimit": 58,
    "pay": 6,
    "expenses": 20,
    "cases": [
      {
        "person": {
          "face": 946226
        },
        "docs": {
          "passport": {
            "name": "Omar Wren",
            "id": "P-2017",
            "nation": "Republia",
            "dob": "01.01.45",
            "exp": "21.07.84",
            "face": 946226
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 585562
        },
        "docs": {
          "passport": {
            "name": "Putu Ivan",
            "id": "P-1272",
            "nation": "United Fed",
            "dob": "20.06.71",
            "exp": "17.12.84",
            "face": 585562
          },
          "permit": {
            "name": "Putu Ivan",
            "id": "I-1888",
            "purpose": "Kunjungan",
            "duration": "14",
            "exp": "22.06.84"
          },
          "workcard": {
            "name": "Putu Ivan",
            "id": "W-1681",
            "field": "Konstruksi",
            "employer": "NordWorks",
            "exp": "17.02.84",
            "face": 585562
          }
        }
      },
      {
        "person": {
          "face": 662824
        },
        "docs": {
          "permit": {
            "name": "Yani Orlov",
            "id": "I-1160",
            "purpose": "Transit",
            "duration": "2",
            "exp": "18.11.84"
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 183901
        },
        "docs": {
          "passport": {
            "name": "Ena Hale",
            "id": "P-1532",
            "nation": "Antegria",
            "dob": "12.06.63",
            "exp": "20.07.84",
            "face": 183901
          },
          "permit": {
            "name": "Faro Garo",
            "id": "I-1779",
            "purpose": "Kunjungan",
            "duration": "6",
            "exp": "18.02.84"
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      }
    ]
  },
  {
    "today": "18.01.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match"
    ],
    "timeLimit": 57,
    "pay": 6,
    "expenses": 18,
    "cases": [
      {
        "person": {
          "face": 793439
        },
        "docs": {
          "passport": {
            "name": "Gita Dorin",
            "id": "P-1360",
            "nation": "Impor",
            "dob": "05.09.55",
            "exp": "20.02.84",
            "face": 793439
          },
          "permit": {
            "name": "Uma Kern",
            "id": "I-1801",
            "purpose": "Kunjungan",
            "duration": "10",
            "exp": "22.07.84"
          },
          "workcard": {
            "name": "Gita Dorin",
            "id": "W-1464",
            "field": "Dapur",
            "employer": "BrevCorp",
            "exp": "21.05.84",
            "face": 793439
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 521709
        },
        "docs": {
          "passport": {
            "name": "Uma Sato",
            "id": "P-1829",
            "nation": "Obristan",
            "dob": "05.07.72",
            "exp": "18.03.84",
            "face": 521709
          },
          "permit": {
            "name": "Uma Sato",
            "id": "I-1406",
            "purpose": "Transit",
            "duration": "13",
            "exp": "20.07.84"
          }
        }
      },
      {
        "person": {
          "face": 832310
        },
        "docs": {
          "passport": {
            "name": "Omar Ivan",
            "id": "P-1392",
            "nation": "Antegria",
            "dob": "03.05.41",
            "exp": "20.11.84",
            "face": 832310
          },
          "permit": {
            "name": "Yani Pavel",
            "id": "I-1238",
            "purpose": "Kerja",
            "duration": "12",
            "exp": "18.05.84"
          },
          "workcard": {
            "name": "Omar Ivan",
            "id": "W-1749",
            "field": "Logistik",
            "employer": "HarborCo",
            "exp": "22.02.84",
            "face": 832310
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 459252
        },
        "docs": {
          "passport": {
            "name": "Ena Marek",
            "id": "P-1241",
            "nation": "Arstotzka",
            "dob": "07.02.55",
            "exp": "18.10.84",
            "face": 459252
          },
          "workcard": {
            "name": "Ena Marek",
            "id": "W-1398",
            "field": "Kebersihan",
            "employer": "NordWorks",
            "exp": "20.09.84",
            "face": 459252
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      }
    ]
  },
  {
    "today": "19.01.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match"
    ],
    "timeLimit": 56,
    "pay": 6,
    "expenses": 19,
    "cases": [
      {
        "person": {
          "face": 307064
        },
        "docs": {
          "passport": {
            "name": "Putu Tarn",
            "id": "P-1962",
            "nation": "United Fed",
            "dob": "15.02.59",
            "exp": "23.08.84",
            "face": 307064
          },
          "permit": {
            "name": "Putu Tarn",
            "id": "I-1693",
            "purpose": "Kunjungan",
            "duration": "12",
            "exp": "19.09.84"
          }
        }
      },
      {
        "person": {
          "face": 586944
        },
        "docs": {
          "passport": {
            "name": "Tono Costa",
            "id": "P-1490",
            "nation": "Obristan",
            "dob": "21.03.50",
            "exp": "22.08.84",
            "face": 586944
          },
          "permit": {
            "name": "Dima Dorin",
            "id": "I-1934",
            "purpose": "Keluarga",
            "duration": "11",
            "exp": "20.08.84"
          },
          "workcard": {
            "name": "Tono Costa",
            "id": "W-1964",
            "field": "Manufaktur",
            "employer": "CivicLab",
            "exp": "22.02.84",
            "face": 586944
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 884116
        },
        "docs": {
          "passport": {
            "name": "Yani Yuri",
            "id": "P-1915",
            "nation": "Antegria",
            "dob": "08.10.66",
            "exp": "19.10.84",
            "face": 884116
          },
          "permit": {
            "name": "Yani Yuri",
            "id": "I-1624",
            "purpose": "Keluarga",
            "duration": "13",
            "exp": "23.05.84"
          }
        }
      },
      {
        "person": {
          "face": 421298
        },
        "docs": {
          "passport": {
            "name": "Gita Voss",
            "id": "P-1440",
            "nation": "Obristan",
            "dob": "23.04.75",
            "exp": "24.02.84",
            "face": 421298
          },
          "permit": {
            "name": "Gita Voss",
            "id": "I-1208",
            "purpose": "Kerja",
            "duration": "3",
            "exp": "20.10.84"
          },
          "workcard": {
            "name": "Gita Voss",
            "id": "W-1273",
            "field": "Logistik",
            "employer": "NordWorks",
            "exp": "22.01.85",
            "face": 421298
          }
        }
      }
    ]
  },
  {
    "today": "20.01.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match"
    ],
    "timeLimit": 60,
    "pay": 6,
    "expenses": 20,
    "cases": [
      {
        "person": {
          "face": 286362
        },
        "docs": {
          "passport": {
            "name": "Zaki Jaro",
            "id": "P-1363",
            "nation": "Kolechia",
            "dob": "01.11.58",
            "exp": "20.02.84",
            "face": 286362
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 716554
        },
        "docs": {
          "passport": {
            "name": "Vera Orlov",
            "id": "P-1256",
            "nation": "Obristan",
            "dob": "04.09.47",
            "exp": "25.05.84",
            "face": 716554
          },
          "permit": {
            "name": "Wati Sato",
            "id": "I-1518",
            "purpose": "Kunjungan",
            "duration": "8",
            "exp": "21.04.84"
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 125913
        },
        "docs": {
          "passport": {
            "name": "Gita Wren",
            "id": "P-1694",
            "nation": "Impor",
            "dob": "07.11.60",
            "exp": "23.09.84",
            "face": 125913
          },
          "permit": {
            "name": "Gita Wren",
            "id": "I-1281",
            "purpose": "Keluarga",
            "duration": "3",
            "exp": "25.03.84"
          }
        }
      },
      {
        "person": {
          "face": 133608
        },
        "docs": {
          "passport": {
            "name": "Wati Ivan",
            "id": "P-1822",
            "nation": "Kolechia",
            "dob": "28.10.46",
            "exp": "24.10.84",
            "face": 133608
          },
          "permit": {
            "name": "Wati Ivan",
            "id": "I-1937",
            "purpose": "Keluarga",
            "duration": "4",
            "exp": "21.11.84"
          }
        }
      }
    ]
  },
  {
    "today": "21.01.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired"
    ],
    "timeLimit": 54,
    "pay": 7,
    "expenses": 22,
    "cases": [
      {
        "person": {
          "face": 512951
        },
        "docs": {
          "passport": {
            "name": "Putu Kern",
            "id": "P-1961",
            "nation": "Impor",
            "dob": "10.11.63",
            "exp": "26.07.84",
            "face": 512951
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 832203
        },
        "docs": {
          "passport": {
            "name": "Tono Quinn",
            "id": "P-1517",
            "nation": "Obristan",
            "dob": "28.07.53",
            "exp": "26.06.84",
            "face": 832203
          },
          "permit": {
            "name": "Tono Quinn",
            "id": "I-1246",
            "purpose": "Studi",
            "duration": "2",
            "exp": "24.08.84"
          },
          "workcard": {
            "name": "Tono Quinn",
            "id": "W-1622",
            "field": "Pertanian",
            "employer": "CivicLab",
            "exp": "24.06.84",
            "face": 832203
          }
        }
      },
      {
        "person": {
          "face": 42001
        },
        "docs": {
          "passport": {
            "name": "Faro Voss",
            "id": "P-1702",
            "nation": "Antegria",
            "dob": "22.05.68",
            "exp": "21.09.84",
            "face": 42001
          },
          "permit": {
            "name": "Ira Hale",
            "id": "I-1472",
            "purpose": "Transit",
            "duration": "7",
            "exp": "21.04.84"
          },
          "workcard": {
            "name": "Faro Voss",
            "id": "W-1194",
            "field": "Pertanian",
            "employer": "CivicLab",
            "exp": "22.11.84",
            "face": 42001
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 360536
        },
        "docs": {
          "passport": {
            "name": "Rani Umar",
            "id": "P-2029",
            "nation": "Republia",
            "dob": "23.07.46",
            "exp": "22.07.84",
            "face": 360536
          },
          "permit": {
            "name": "Ari Brun",
            "id": "I-1923",
            "purpose": "Studi",
            "duration": "2",
            "exp": "21.12.84"
          },
          "workcard": {
            "name": "Rani Umar",
            "id": "W-1488",
            "field": "Logistik",
            "employer": "CivicLab",
            "exp": "21.09.84",
            "face": 360536
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      }
    ]
  },
  {
    "today": "22.01.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired"
    ],
    "timeLimit": 53,
    "pay": 7,
    "expenses": 23,
    "cases": [
      {
        "person": {
          "face": 753536
        },
        "docs": {
          "passport": {
            "name": "Sari Brun",
            "id": "P-1725",
            "nation": "Arstotzka",
            "dob": "22.08.75",
            "exp": "27.11.84",
            "face": 753536
          },
          "permit": {
            "name": "Sari Brun",
            "id": "I-1702",
            "purpose": "Studi",
            "duration": "11",
            "exp": "27.07.84"
          },
          "workcard": {
            "name": "Sari Brun",
            "id": "W-1887",
            "field": "Logistik",
            "employer": "CivicLab",
            "exp": "24.01.85",
            "face": 753536
          }
        }
      },
      {
        "person": {
          "face": 742554
        },
        "docs": {
          "passport": {
            "name": "Kira Garo",
            "id": "P-1615",
            "nation": "Obristan",
            "dob": "18.03.42",
            "exp": "25.07.84",
            "face": 742554
          },
          "permit": {
            "name": "Kira Garo",
            "id": "I-1760",
            "purpose": "Studi",
            "duration": "14",
            "exp": "25.05.84"
          }
        }
      },
      {
        "person": {
          "face": 539232
        },
        "docs": {
          "passport": {
            "name": "Ena Voss",
            "id": "P-1434",
            "nation": "United Fed",
            "dob": "20.04.53",
            "exp": "25.09.84",
            "face": 539232
          },
          "permit": {
            "name": "Vera Tarn",
            "id": "I-1210",
            "purpose": "Transit",
            "duration": "5",
            "exp": "24.01.85"
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 541661
        },
        "docs": {
          "passport": {
            "name": "Ena Erik",
            "id": "P-1870",
            "nation": "United Fed",
            "dob": "22.08.75",
            "exp": "26.09.84",
            "face": 541661
          },
          "permit": {
            "name": "Ena Erik",
            "id": "I-1522",
            "purpose": "Kerja",
            "duration": "9",
            "exp": "24.05.84"
          },
          "workcard": {
            "name": "Ena Erik",
            "id": "W-1494",
            "field": "Konstruksi",
            "employer": "HarborCo",
            "exp": "23.01.85",
            "face": 541661
          }
        }
      }
    ]
  },
  {
    "today": "23.01.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired"
    ],
    "timeLimit": 52,
    "pay": 7,
    "expenses": 24,
    "cases": [
      {
        "person": {
          "face": 30803
        },
        "docs": {
          "passport": {
            "name": "Sari Kern",
            "id": "P-1492",
            "nation": "Obristan",
            "dob": "15.02.55",
            "exp": "23.04.84",
            "face": 30803
          },
          "permit": {
            "name": "Sari Kern",
            "id": "I-1845",
            "purpose": "Kunjungan",
            "duration": "8",
            "exp": "23.06.84"
          }
        }
      },
      {
        "person": {
          "face": 266568
        },
        "docs": {
          "passport": {
            "name": "Lina Fenn",
            "id": "P-1971",
            "nation": "Kolechia",
            "dob": "21.05.62",
            "exp": "23.07.84",
            "face": 266568
          },
          "permit": {
            "name": "Lina Fenn",
            "id": "I-1246",
            "purpose": "Transit",
            "duration": "5",
            "exp": "27.04.84"
          }
        }
      },
      {
        "person": {
          "face": 635177
        },
        "docs": {
          "passport": {
            "name": "Sari Hale",
            "id": "P-1659",
            "nation": "United Fed",
            "dob": "20.04.60",
            "exp": "25.10.84",
            "face": 635177
          },
          "permit": {
            "name": "Sari Hale",
            "id": "I-1317",
            "purpose": "Studi",
            "duration": "6",
            "exp": "16.11.83"
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "permit",
          "field": "exp",
          "reason": "Izin Masuk kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 987768
        },
        "docs": {
          "passport": {
            "name": "Tono Hale",
            "id": "P-1769",
            "nation": "Antegria",
            "dob": "08.03.58",
            "exp": "28.02.84",
            "face": 987768
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      }
    ]
  },
  {
    "today": "24.01.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired"
    ],
    "timeLimit": 51,
    "pay": 7,
    "expenses": 22,
    "cases": [
      {
        "person": {
          "face": 74548
        },
        "docs": {
          "passport": {
            "name": "Zaki Tarn",
            "id": "P-1244",
            "nation": "Arstotzka",
            "dob": "22.09.53",
            "exp": "24.12.84",
            "face": 74548
          },
          "permit": {
            "name": "Hadi Hale",
            "id": "I-1530",
            "purpose": "Studi",
            "duration": "3",
            "exp": "28.01.85"
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 327995
        },
        "docs": {
          "permit": {
            "name": "Nora Erik",
            "id": "I-1407",
            "purpose": "Kerja",
            "duration": "8",
            "exp": "26.05.84"
          },
          "workcard": {
            "name": "Nora Erik",
            "id": "W-2015",
            "field": "Konstruksi",
            "employer": "HarborCo",
            "exp": "26.12.84",
            "face": 327995
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 300450
        },
        "docs": {
          "passport": {
            "name": "Faro Orlov",
            "id": "P-1292",
            "nation": "United Fed",
            "dob": "07.10.40",
            "exp": "26.12.84",
            "face": 300450
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 512123
        },
        "docs": {
          "passport": {
            "name": "Wati Marek",
            "id": "P-2037",
            "nation": "Kolechia",
            "dob": "06.06.43",
            "exp": "26.12.84",
            "face": 512123
          },
          "permit": {
            "name": "Wati Marek",
            "id": "I-2012",
            "purpose": "Transit",
            "duration": "12",
            "exp": "28.06.84"
          },
          "workcard": {
            "name": "Wati Marek",
            "id": "W-1966",
            "field": "Manufaktur",
            "employer": "NordWorks",
            "exp": "27.02.84",
            "face": 512123
          }
        }
      }
    ]
  },
  {
    "today": "25.01.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired"
    ],
    "timeLimit": 55,
    "pay": 7,
    "expenses": 23,
    "cases": [
      {
        "person": {
          "face": 136458
        },
        "docs": {
          "permit": {
            "name": "Zaki Nadi",
            "id": "I-2032",
            "purpose": "Kunjungan",
            "duration": "10",
            "exp": "25.04.84"
          },
          "workcard": {
            "name": "Zaki Nadi",
            "id": "W-1194",
            "field": "Dapur",
            "employer": "CivicLab",
            "exp": "28.07.84",
            "face": 136458
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 584624
        },
        "docs": {
          "passport": {
            "name": "Ira Pavel",
            "id": "P-2040",
            "nation": "Arstotzka",
            "dob": "17.11.45",
            "exp": "25.09.84",
            "face": 584624
          },
          "permit": {
            "name": "Ira Pavel",
            "id": "I-1989",
            "purpose": "Studi",
            "duration": "4",
            "exp": "26.03.84"
          }
        }
      },
      {
        "person": {
          "face": 481881
        },
        "docs": {
          "passport": {
            "name": "Putu Brun",
            "id": "P-1473",
            "nation": "Antegria",
            "dob": "06.12.68",
            "exp": "28.12.84",
            "face": 481881
          },
          "permit": {
            "name": "Putu Brun",
            "id": "I-1390",
            "purpose": "Studi",
            "duration": "6",
            "exp": "28.02.84"
          },
          "workcard": {
            "name": "Putu Brun",
            "id": "W-1522",
            "field": "Dapur",
            "employer": "CivicLab",
            "exp": "27.10.84",
            "face": 481881
          }
        }
      },
      {
        "person": {
          "face": 38735
        },
        "docs": {
          "passport": {
            "name": "Rani Nadi",
            "id": "P-1733",
            "nation": "United Fed",
            "dob": "12.01.61",
            "exp": "25.04.84",
            "face": 38735
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      }
    ]
  },
  {
    "today": "26.01.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired"
    ],
    "timeLimit": 54,
    "pay": 7,
    "expenses": 24,
    "cases": [
      {
        "person": {
          "face": 815151
        },
        "docs": {
          "permit": {
            "name": "Uma Dorin",
            "id": "I-1965",
            "purpose": "Kunjungan",
            "duration": "14",
            "exp": "28.06.84"
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 742231
        },
        "docs": {
          "passport": {
            "name": "Zaki Erik",
            "id": "P-1974",
            "nation": "Arstotzka",
            "dob": "24.10.72",
            "exp": "28.08.84",
            "face": 742231
          },
          "permit": {
            "name": "Zaki Erik",
            "id": "I-1598",
            "purpose": "Kunjungan",
            "duration": "11",
            "exp": "28.08.84"
          }
        }
      },
      {
        "person": {
          "face": 463199
        },
        "docs": {
          "permit": {
            "name": "Ira Garo",
            "id": "I-1317",
            "purpose": "Kerja",
            "duration": "8",
            "exp": "26.08.84"
          },
          "workcard": {
            "name": "Ira Garo",
            "id": "W-1437",
            "field": "Konstruksi",
            "employer": "UnionMek",
            "exp": "28.02.84",
            "face": 463199
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 136444
        },
        "docs": {
          "passport": {
            "name": "Lina Quinn",
            "id": "P-1358",
            "nation": "United Fed",
            "dob": "20.01.55",
            "exp": "28.07.84",
            "face": 136444
          },
          "permit": {
            "name": "Lina Quinn",
            "id": "I-1810",
            "purpose": "Studi",
            "duration": "12",
            "exp": "28.01.85"
          }
        }
      }
    ]
  },
  {
    "today": "27.01.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired"
    ],
    "timeLimit": 53,
    "pay": 7,
    "expenses": 22,
    "cases": [
      {
        "person": {
          "face": 813797
        },
        "docs": {
          "passport": {
            "name": "Ena Nadi",
            "id": "P-1360",
            "nation": "Arstotzka",
            "dob": "28.12.41",
            "exp": "28.07.84",
            "face": 813797
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 511380
        },
        "docs": {
          "passport": {
            "name": "Miko Fenn",
            "id": "P-1814",
            "nation": "Obristan",
            "dob": "08.06.42",
            "exp": "28.12.84",
            "face": 511380
          },
          "permit": {
            "name": "Miko Fenn",
            "id": "I-1787",
            "purpose": "Studi",
            "duration": "11",
            "exp": "28.03.84"
          }
        }
      },
      {
        "person": {
          "face": 280107
        },
        "docs": {
          "passport": {
            "name": "Dima Adler",
            "id": "P-1945",
            "nation": "Obristan",
            "dob": "25.11.56",
            "exp": "28.10.84",
            "face": 280107
          },
          "permit": {
            "name": "Dima Adler",
            "id": "I-1525",
            "purpose": "Transit",
            "duration": "13",
            "exp": "28.11.84"
          },
          "workcard": {
            "name": "Dima Adler",
            "id": "W-1277",
            "field": "Kebersihan",
            "employer": "BrevCorp",
            "exp": "28.05.84",
            "face": 280107
          }
        }
      },
      {
        "person": {
          "face": 190567
        },
        "docs": {
          "passport": {
            "name": "Uma Marek",
            "id": "P-1583",
            "nation": "Obristan",
            "dob": "07.05.57",
            "exp": "27.09.84",
            "face": 190567
          },
          "permit": {
            "name": "Uma Marek",
            "id": "I-2089",
            "purpose": "Kerja",
            "duration": "4",
            "exp": "28.12.84"
          },
          "workcard": {
            "name": "Uma Marek",
            "id": "W-1324",
            "field": "Konstruksi",
            "employer": "BrevCorp",
            "exp": "28.05.84",
            "face": 190567
          }
        }
      }
    ]
  },
  {
    "today": "28.01.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired"
    ],
    "timeLimit": 52,
    "pay": 7,
    "expenses": 23,
    "cases": [
      {
        "person": {
          "face": 6561
        },
        "docs": {
          "passport": {
            "name": "Tono Jaro",
            "id": "P-1455",
            "nation": "Republia",
            "dob": "21.01.60",
            "exp": "28.09.84",
            "face": 6561
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 980643
        },
        "docs": {
          "passport": {
            "name": "Ira Adler",
            "id": "P-1545",
            "nation": "Impor",
            "dob": "23.02.56",
            "exp": "28.08.84",
            "face": 980643
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 532707
        },
        "docs": {
          "passport": {
            "name": "Zaki Kern",
            "id": "P-1283",
            "nation": "United Fed",
            "dob": "02.07.48",
            "exp": "28.09.84",
            "face": 532707
          },
          "permit": {
            "name": "Zaki Kern",
            "id": "I-2057",
            "purpose": "Transit",
            "duration": "5",
            "exp": "28.01.85"
          }
        }
      },
      {
        "person": {
          "face": 956089
        },
        "docs": {
          "passport": {
            "name": "Caro Jaro",
            "id": "P-1801",
            "nation": "Obristan",
            "dob": "06.12.61",
            "exp": "28.04.84",
            "face": 956089
          },
          "permit": {
            "name": "Caro Jaro",
            "id": "I-1746",
            "purpose": "Kerja",
            "duration": "3",
            "exp": "28.02.84"
          },
          "workcard": {
            "name": "Caro Jaro",
            "id": "W-1327",
            "field": "Kebersihan",
            "employer": "CivicLab",
            "exp": "28.10.84",
            "face": 956089
          }
        }
      }
    ]
  },
  {
    "today": "01.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired"
    ],
    "timeLimit": 51,
    "pay": 7,
    "expenses": 24,
    "cases": [
      {
        "person": {
          "face": 110361
        },
        "docs": {
          "passport": {
            "name": "Joko Jaro",
            "id": "P-1777",
            "nation": "Arstotzka",
            "dob": "10.10.49",
            "exp": "06.12.84",
            "face": 110361
          },
          "permit": {
            "name": "Joko Jaro",
            "id": "I-1507",
            "purpose": "Kunjungan",
            "duration": "11",
            "exp": "06.01.85"
          },
          "workcard": {
            "name": "Joko Jaro",
            "id": "W-1274",
            "field": "Dapur",
            "employer": "BrevCorp",
            "exp": "05.01.85",
            "face": 110361
          }
        }
      },
      {
        "person": {
          "face": 440507
        },
        "docs": {
          "passport": {
            "name": "Ari Umar",
            "id": "P-1286",
            "nation": "Arstotzka",
            "dob": "10.12.47",
            "exp": "03.04.84",
            "face": 440507
          },
          "permit": {
            "name": "Ari Umar",
            "id": "I-2085",
            "purpose": "Transit",
            "duration": "13",
            "exp": "04.12.84"
          }
        }
      },
      {
        "person": {
          "face": 559928
        },
        "docs": {
          "passport": {
            "name": "Lina Pavel",
            "id": "P-2053",
            "nation": "Republia",
            "dob": "03.01.67",
            "exp": "01.08.83",
            "face": 559928
          },
          "permit": {
            "name": "Lina Pavel",
            "id": "I-1396",
            "purpose": "Kerja",
            "duration": "12",
            "exp": "05.02.85"
          },
          "workcard": {
            "name": "Lina Pavel",
            "id": "W-1794",
            "field": "Pertanian",
            "employer": "CivicLab",
            "exp": "04.12.84",
            "face": 559928
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "passport",
          "field": "exp",
          "reason": "Paspor kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 431751
        },
        "docs": {
          "passport": {
            "name": "Faro Marek",
            "id": "P-1675",
            "nation": "Obristan",
            "dob": "12.02.50",
            "exp": "06.07.84",
            "face": 431751
          },
          "permit": {
            "name": "Faro Marek",
            "id": "I-1969",
            "purpose": "Studi",
            "duration": "6",
            "exp": "01.01.84"
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "permit",
          "field": "exp",
          "reason": "Izin Masuk kedaluwarsa."
        }
      }
    ]
  },
  {
    "today": "02.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired"
    ],
    "timeLimit": 55,
    "pay": 7,
    "expenses": 22,
    "cases": [
      {
        "person": {
          "face": 256262
        },
        "docs": {
          "passport": {
            "name": "Vera Marek",
            "id": "P-2015",
            "nation": "Republia",
            "dob": "03.05.55",
            "exp": "04.04.84",
            "face": 256262
          },
          "permit": {
            "name": "Vera Marek",
            "id": "I-1476",
            "purpose": "Kunjungan",
            "duration": "8",
            "exp": "03.12.84"
          }
        }
      },
      {
        "person": {
          "face": 243309
        },
        "docs": {
          "passport": {
            "name": "Gita Lorn",
            "id": "P-1572",
            "nation": "Kolechia",
            "dob": "14.08.59",
            "exp": "04.10.84",
            "face": 243309
          },
          "permit": {
            "name": "Vera Lorn",
            "id": "I-1491",
            "purpose": "Keluarga",
            "duration": "5",
            "exp": "07.03.84"
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 408600
        },
        "docs": {
          "permit": {
            "name": "Caro Umar",
            "id": "I-2062",
            "purpose": "Transit",
            "duration": "4",
            "exp": "06.02.85"
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 593588
        },
        "docs": {
          "permit": {
            "name": "Vera Brun",
            "id": "I-2130",
            "purpose": "Keluarga",
            "duration": "2",
            "exp": "06.06.84"
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      }
    ]
  },
  {
    "today": "03.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match"
    ],
    "timeLimit": 51,
    "pay": 7,
    "expenses": 25,
    "cases": [
      {
        "person": {
          "face": 624362
        },
        "docs": {
          "passport": {
            "name": "Ira Wren",
            "id": "P-1886",
            "nation": "Republia",
            "dob": "16.03.46",
            "exp": "08.08.84",
            "face": 624362
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 260186
        },
        "docs": {
          "passport": {
            "name": "Wati Ivan",
            "id": "P-1409",
            "nation": "Obristan",
            "dob": "18.08.66",
            "exp": "02.12.83",
            "face": 260186
          },
          "permit": {
            "name": "Wati Ivan",
            "id": "I-1836",
            "purpose": "Keluarga",
            "duration": "14",
            "exp": "06.03.84"
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "passport",
          "field": "exp",
          "reason": "Paspor kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 739809
        },
        "docs": {
          "permit": {
            "name": "Lina Wren",
            "id": "I-2119",
            "purpose": "Kunjungan",
            "duration": "9",
            "exp": "05.12.84"
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 252417
        },
        "docs": {
          "passport": {
            "name": "Zaki Adler",
            "id": "P-2027",
            "nation": "Impor",
            "dob": "27.10.73",
            "exp": "03.09.84",
            "face": 252417
          },
          "permit": {
            "name": "Zaki Adler",
            "id": "I-1805",
            "purpose": "Keluarga",
            "duration": "11",
            "exp": "05.10.84"
          }
        }
      }
    ]
  },
  {
    "today": "04.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match"
    ],
    "timeLimit": 50,
    "pay": 7,
    "expenses": 26,
    "cases": [
      {
        "person": {
          "face": 232644
        },
        "docs": {
          "passport": {
            "name": "Ena Quinn",
            "id": "P-1646",
            "nation": "Obristan",
            "dob": "26.06.61",
            "exp": "09.04.84",
            "face": 232644
          },
          "permit": {
            "name": "Ena Quinn",
            "id": "I-1482",
            "purpose": "Kunjungan",
            "duration": "10",
            "exp": "09.10.84"
          },
          "workcard": {
            "name": "Ena Quinn",
            "id": "W-1778",
            "field": "Logistik",
            "employer": "BrevCorp",
            "exp": "07.03.84",
            "face": 232644
          }
        }
      },
      {
        "person": {
          "face": 238245
        },
        "docs": {
          "permit": {
            "name": "Caro Radu",
            "id": "I-1908",
            "purpose": "Kunjungan",
            "duration": "12",
            "exp": "08.03.84"
          },
          "workcard": {
            "name": "Caro Radu",
            "id": "W-1407",
            "field": "Logistik",
            "employer": "CivicLab",
            "exp": "08.07.84",
            "face": 238245
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 997335
        },
        "docs": {
          "passport": {
            "name": "Rani Quinn",
            "id": "P-1952",
            "nation": "Obristan",
            "dob": "14.01.63",
            "exp": "07.01.85",
            "face": 997335
          },
          "permit": {
            "name": "Rani Quinn",
            "id": "I-1749",
            "purpose": "Studi",
            "duration": "8",
            "exp": "04.10.84"
          }
        }
      },
      {
        "person": {
          "face": 995249
        },
        "docs": {
          "passport": {
            "name": "Wati Nadi",
            "id": "P-1609",
            "nation": "Republia",
            "dob": "15.03.60",
            "exp": "04.07.84",
            "face": 995249
          },
          "permit": {
            "name": "Wati Nadi",
            "id": "I-1919",
            "purpose": "Kerja",
            "duration": "3",
            "exp": "09.06.84"
          },
          "workcard": {
            "name": "Wati Nadi",
            "id": "W-1989",
            "field": "Pertanian",
            "employer": "BrevCorp",
            "exp": "04.04.84",
            "face": 995249
          }
        }
      }
    ]
  },
  {
    "today": "05.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match"
    ],
    "timeLimit": 49,
    "pay": 7,
    "expenses": 24,
    "cases": [
      {
        "person": {
          "face": 981002
        },
        "docs": {
          "permit": {
            "name": "Zaki Tarn",
            "id": "I-1465",
            "purpose": "Kerja",
            "duration": "12",
            "exp": "09.06.84"
          },
          "workcard": {
            "name": "Zaki Tarn",
            "id": "W-1941",
            "field": "Konstruksi",
            "employer": "BrevCorp",
            "exp": "06.02.85",
            "face": 981002
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 964204
        },
        "docs": {
          "passport": {
            "name": "Hadi Pavel",
            "id": "P-1604",
            "nation": "Republia",
            "dob": "28.07.46",
            "exp": "05.05.84",
            "face": 964204
          },
          "workcard": {
            "name": "Hadi Pavel",
            "id": "W-1822",
            "field": "Pertanian",
            "employer": "NordWorks",
            "exp": "07.12.84",
            "face": 964204
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 964413
        },
        "docs": {
          "passport": {
            "name": "Dima Voss",
            "id": "P-1412",
            "nation": "Impor",
            "dob": "27.01.46",
            "exp": "06.01.85",
            "face": 964413
          },
          "permit": {
            "name": "Dima Voss",
            "id": "I-1683",
            "purpose": "Transit",
            "duration": "9",
            "exp": "09.09.84"
          }
        }
      },
      {
        "person": {
          "face": 113143
        },
        "docs": {
          "passport": {
            "name": "Bela Lorn",
            "id": "P-1440",
            "nation": "Obristan",
            "dob": "03.11.73",
            "exp": "01.11.83",
            "face": 113143
          },
          "permit": {
            "name": "Bela Lorn",
            "id": "I-1279",
            "purpose": "Kerja",
            "duration": "7",
            "exp": "08.09.84"
          },
          "workcard": {
            "name": "Bela Lorn",
            "id": "W-1437",
            "field": "Logistik",
            "employer": "CivicLab",
            "exp": "06.03.84",
            "face": 113143
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "passport",
          "field": "exp",
          "reason": "Paspor kedaluwarsa."
        }
      }
    ]
  },
  {
    "today": "06.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match"
    ],
    "timeLimit": 48,
    "pay": 7,
    "expenses": 25,
    "cases": [
      {
        "person": {
          "face": 70512
        },
        "docs": {
          "passport": {
            "name": "Nora Radu",
            "id": "P-1861",
            "nation": "Impor",
            "dob": "26.11.48",
            "exp": "07.11.84",
            "face": 70512
          },
          "permit": {
            "name": "Nora Radu",
            "id": "I-1249",
            "purpose": "Kunjungan",
            "duration": "10",
            "exp": "11.09.84"
          },
          "workcard": {
            "name": "Nora Radu",
            "id": "W-1286",
            "field": "Dapur",
            "employer": "BrevCorp",
            "exp": "07.12.84",
            "face": 70512
          }
        }
      },
      {
        "person": {
          "face": 693986
        },
        "docs": {
          "passport": {
            "name": "Wati Ivan",
            "id": "P-1540",
            "nation": "Arstotzka",
            "dob": "15.02.52",
            "exp": "08.05.84",
            "face": 693986
          },
          "permit": {
            "name": "Wati Ivan",
            "id": "I-2132",
            "purpose": "Transit",
            "duration": "2",
            "exp": "11.02.85"
          },
          "workcard": {
            "name": "Wati Ivan",
            "id": "W-2039",
            "field": "Dapur",
            "employer": "NordWorks",
            "exp": "06.01.85",
            "face": 449491
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 216280
        },
        "docs": {
          "passport": {
            "name": "Kira Pavel",
            "id": "P-1312",
            "nation": "Obristan",
            "dob": "11.03.74",
            "exp": "10.09.84",
            "face": 216280
          },
          "permit": {
            "name": "Kira Pavel",
            "id": "I-1936",
            "purpose": "Keluarga",
            "duration": "12",
            "exp": "07.01.85"
          },
          "workcard": {
            "name": "Kira Pavel",
            "id": "W-1905",
            "field": "Manufaktur",
            "employer": "HarborCo",
            "exp": "11.02.85",
            "face": 216280
          }
        }
      },
      {
        "person": {
          "face": 933779
        },
        "docs": {
          "passport": {
            "name": "Miko Pavel",
            "id": "P-2161",
            "nation": "Impor",
            "dob": "19.11.48",
            "exp": "01.01.84",
            "face": 933779
          },
          "permit": {
            "name": "Miko Pavel",
            "id": "I-1336",
            "purpose": "Kerja",
            "duration": "10",
            "exp": "09.02.85"
          },
          "workcard": {
            "name": "Miko Pavel",
            "id": "W-2116",
            "field": "Kebersihan",
            "employer": "CivicLab",
            "exp": "08.09.84",
            "face": 933779
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "passport",
          "field": "exp",
          "reason": "Paspor kedaluwarsa."
        }
      }
    ]
  },
  {
    "today": "07.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match"
    ],
    "timeLimit": 52,
    "pay": 7,
    "expenses": 26,
    "cases": [
      {
        "person": {
          "face": 700691
        },
        "docs": {
          "passport": {
            "name": "Dima Umar",
            "id": "P-2027",
            "nation": "Kolechia",
            "dob": "12.08.46",
            "exp": "09.08.84",
            "face": 700691
          },
          "permit": {
            "name": "Dima Umar",
            "id": "I-1616",
            "purpose": "Studi",
            "duration": "6",
            "exp": "10.12.84"
          },
          "workcard": {
            "name": "Dima Umar",
            "id": "W-1698",
            "field": "Logistik",
            "employer": "UnionMek",
            "exp": "09.07.84",
            "face": 700691
          }
        }
      },
      {
        "person": {
          "face": 464692
        },
        "docs": {
          "passport": {
            "name": "Faro Tarn",
            "id": "P-1693",
            "nation": "Obristan",
            "dob": "27.01.59",
            "exp": "11.04.84",
            "face": 464692
          },
          "permit": {
            "name": "Omar Garo",
            "id": "I-2072",
            "purpose": "Kerja",
            "duration": "7",
            "exp": "09.02.85"
          },
          "workcard": {
            "name": "Faro Tarn",
            "id": "W-2008",
            "field": "Logistik",
            "employer": "UnionMek",
            "exp": "12.09.84",
            "face": 464692
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 819397
        },
        "docs": {
          "permit": {
            "name": "Nora Nadi",
            "id": "I-1993",
            "purpose": "Kunjungan",
            "duration": "5",
            "exp": "11.10.84"
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 317965
        },
        "docs": {
          "passport": {
            "name": "Tono Umar",
            "id": "P-1504",
            "nation": "Antegria",
            "dob": "24.06.69",
            "exp": "11.02.85",
            "face": 317965
          },
          "permit": {
            "name": "Tono Umar",
            "id": "I-1920",
            "purpose": "Transit",
            "duration": "10",
            "exp": "06.10.83"
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "permit",
          "field": "exp",
          "reason": "Izin Masuk kedaluwarsa."
        }
      }
    ]
  },
  {
    "today": "08.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match"
    ],
    "timeLimit": 51,
    "pay": 7,
    "expenses": 24,
    "cases": [
      {
        "person": {
          "face": 23799
        },
        "docs": {
          "passport": {
            "name": "Joko Sato",
            "id": "P-1312",
            "nation": "Republia",
            "dob": "24.05.51",
            "exp": "11.01.85",
            "face": 23799
          },
          "permit": {
            "name": "Kira Costa",
            "id": "I-1904",
            "purpose": "Kunjungan",
            "duration": "7",
            "exp": "12.05.84"
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 938126
        },
        "docs": {
          "permit": {
            "name": "Kira Fenn",
            "id": "I-1434",
            "purpose": "Kerja",
            "duration": "9",
            "exp": "08.07.84"
          },
          "workcard": {
            "name": "Kira Fenn",
            "id": "W-2145",
            "field": "Konstruksi",
            "employer": "BrevCorp",
            "exp": "12.05.84",
            "face": 938126
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 511562
        },
        "docs": {
          "passport": {
            "name": "Faro Adler",
            "id": "P-2000",
            "nation": "Impor",
            "dob": "10.05.50",
            "exp": "10.05.84",
            "face": 511562
          },
          "permit": {
            "name": "Faro Adler",
            "id": "I-1960",
            "purpose": "Kunjungan",
            "duration": "5",
            "exp": "12.04.84"
          }
        }
      },
      {
        "person": {
          "face": 247151
        },
        "docs": {
          "passport": {
            "name": "Ari Adler",
            "id": "P-1898",
            "nation": "Obristan",
            "dob": "11.11.49",
            "exp": "11.02.85",
            "face": 247151
          },
          "permit": {
            "name": "Ari Adler",
            "id": "I-1510",
            "purpose": "Kerja",
            "duration": "2",
            "exp": "11.10.84"
          },
          "workcard": {
            "name": "Ari Adler",
            "id": "W-2078",
            "field": "Pertanian",
            "employer": "NordWorks",
            "exp": "13.10.84",
            "face": 247151
          }
        }
      }
    ]
  },
  {
    "today": "09.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match"
    ],
    "timeLimit": 50,
    "pay": 7,
    "expenses": 25,
    "cases": [
      {
        "person": {
          "face": 10670
        },
        "docs": {
          "permit": {
            "name": "Wati Garo",
            "id": "I-2126",
            "purpose": "Transit",
            "duration": "6",
            "exp": "14.09.84"
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 436684
        },
        "docs": {
          "permit": {
            "name": "Omar Lorn",
            "id": "I-1446",
            "purpose": "Kunjungan",
            "duration": "8",
            "exp": "13.11.84"
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 641861
        },
        "docs": {
          "passport": {
            "name": "Zaki Fenn",
            "id": "P-1642",
            "nation": "Arstotzka",
            "dob": "15.12.41",
            "exp": "12.06.84",
            "face": 641861
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 419062
        },
        "docs": {
          "passport": {
            "name": "Miko Tarn",
            "id": "P-1642",
            "nation": "Impor",
            "dob": "02.06.67",
            "exp": "09.11.84",
            "face": 419062
          },
          "permit": {
            "name": "Miko Tarn",
            "id": "I-1479",
            "purpose": "Studi",
            "duration": "3",
            "exp": "12.01.85"
          },
          "workcard": {
            "name": "Miko Tarn",
            "id": "W-1664",
            "field": "Dapur",
            "employer": "CivicLab",
            "exp": "09.04.84",
            "face": 419062
          }
        }
      }
    ]
  },
  {
    "today": "10.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match"
    ],
    "timeLimit": 49,
    "pay": 7,
    "expenses": 26,
    "cases": [
      {
        "person": {
          "face": 496237
        },
        "docs": {
          "passport": {
            "name": "Gita Costa",
            "id": "P-1387",
            "nation": "Impor",
            "dob": "17.03.74",
            "exp": "11.07.84",
            "face": 496237
          },
          "permit": {
            "name": "Gita Costa",
            "id": "I-1553",
            "purpose": "Keluarga",
            "duration": "10",
            "exp": "10.08.84"
          },
          "workcard": {
            "name": "Gita Costa",
            "id": "W-1751",
            "field": "Dapur",
            "employer": "UnionMek",
            "exp": "15.09.84",
            "face": 496237
          }
        }
      },
      {
        "person": {
          "face": 313444
        },
        "docs": {
          "permit": {
            "name": "Bela Hale",
            "id": "I-2056",
            "purpose": "Transit",
            "duration": "2",
            "exp": "14.11.84"
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 202156
        },
        "docs": {
          "passport": {
            "name": "Kira Wren",
            "id": "P-1583",
            "nation": "Arstotzka",
            "dob": "19.06.62",
            "exp": "10.08.84",
            "face": 202156
          },
          "permit": {
            "name": "Rani Umar",
            "id": "I-1635",
            "purpose": "Studi",
            "duration": "11",
            "exp": "10.03.84"
          },
          "workcard": {
            "name": "Kira Wren",
            "id": "W-1721",
            "field": "Konstruksi",
            "employer": "CivicLab",
            "exp": "10.03.84",
            "face": 202156
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 792658
        },
        "docs": {
          "passport": {
            "name": "Hadi Lorn",
            "id": "P-1519",
            "nation": "United Fed",
            "dob": "18.12.45",
            "exp": "10.01.85",
            "face": 792658
          },
          "permit": {
            "name": "Hadi Lorn",
            "id": "I-1677",
            "purpose": "Kerja",
            "duration": "5",
            "exp": "10.08.84"
          },
          "workcard": {
            "name": "Hadi Lorn",
            "id": "W-1931",
            "field": "Pertanian",
            "employer": "CivicLab",
            "exp": "11.02.85",
            "face": 792658
          }
        }
      }
    ]
  },
  {
    "today": "11.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match"
    ],
    "timeLimit": 48,
    "pay": 7,
    "expenses": 24,
    "cases": [
      {
        "person": {
          "face": 709106
        },
        "docs": {
          "passport": {
            "name": "Ena Garo",
            "id": "P-2067",
            "nation": "United Fed",
            "dob": "27.05.68",
            "exp": "11.08.84",
            "face": 709106
          },
          "permit": {
            "name": "Ena Garo",
            "id": "I-2021",
            "purpose": "Studi",
            "duration": "4",
            "exp": "12.11.84"
          },
          "workcard": {
            "name": "Ena Garo",
            "id": "W-1821",
            "field": "Manufaktur",
            "employer": "HarborCo",
            "exp": "12.05.84",
            "face": 709106
          }
        }
      },
      {
        "person": {
          "face": 927247
        },
        "docs": {
          "passport": {
            "name": "Zaki Tarn",
            "id": "P-1801",
            "nation": "Arstotzka",
            "dob": "21.05.48",
            "exp": "11.10.84",
            "face": 927192
          },
          "permit": {
            "name": "Zaki Tarn",
            "id": "I-1864",
            "purpose": "Studi",
            "duration": "3",
            "exp": "14.11.84"
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "passport",
          "field": "face",
          "reason": "Foto di Paspor tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 54541
        },
        "docs": {
          "passport": {
            "name": "Joko Voss",
            "id": "P-2131",
            "nation": "Kolechia",
            "dob": "21.07.55",
            "exp": "14.08.84",
            "face": 54541
          },
          "workcard": {
            "name": "Joko Voss",
            "id": "W-1431",
            "field": "Kebersihan",
            "employer": "CivicLab",
            "exp": "12.07.84",
            "face": 54541
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 439194
        },
        "docs": {
          "passport": {
            "name": "Ari Garo",
            "id": "P-1905",
            "nation": "Republia",
            "dob": "03.05.49",
            "exp": "16.06.84",
            "face": 439194
          },
          "permit": {
            "name": "Ari Garo",
            "id": "I-1424",
            "purpose": "Kunjungan",
            "duration": "7",
            "exp": "01.12.83"
          },
          "workcard": {
            "name": "Ari Garo",
            "id": "W-1511",
            "field": "Logistik",
            "employer": "UnionMek",
            "exp": "12.12.84",
            "face": 439194
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "permit",
          "field": "exp",
          "reason": "Izin Masuk kedaluwarsa."
        }
      }
    ]
  },
  {
    "today": "12.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match"
    ],
    "timeLimit": 52,
    "pay": 7,
    "expenses": 25,
    "cases": [
      {
        "person": {
          "face": 801548
        },
        "docs": {
          "permit": {
            "name": "Nora Nadi",
            "id": "I-1494",
            "purpose": "Keluarga",
            "duration": "6",
            "exp": "12.02.85"
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 241679
        },
        "docs": {
          "passport": {
            "name": "Omar Lorn",
            "id": "P-1516",
            "nation": "Kolechia",
            "dob": "10.12.64",
            "exp": "17.06.84",
            "face": 241679
          },
          "permit": {
            "name": "Omar Lorn",
            "id": "I-1687",
            "purpose": "Studi",
            "duration": "13",
            "exp": "16.07.84"
          },
          "workcard": {
            "name": "Omar Lorn",
            "id": "W-1571",
            "field": "Manufaktur",
            "employer": "HarborCo",
            "exp": "15.12.84",
            "face": 241679
          }
        }
      },
      {
        "person": {
          "face": 268562
        },
        "docs": {
          "passport": {
            "name": "Joko Quinn",
            "id": "P-1731",
            "nation": "Kolechia",
            "dob": "27.12.71",
            "exp": "17.12.84",
            "face": 268562
          },
          "workcard": {
            "name": "Joko Quinn",
            "id": "W-1934",
            "field": "Logistik",
            "employer": "UnionMek",
            "exp": "12.04.84",
            "face": 268562
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 460311
        },
        "docs": {
          "passport": {
            "name": "Zaki Garo",
            "id": "P-1539",
            "nation": "Republia",
            "dob": "14.05.67",
            "exp": "17.01.85",
            "face": 460311
          },
          "permit": {
            "name": "Zaki Garo",
            "id": "I-1915",
            "purpose": "Kunjungan",
            "duration": "3",
            "exp": "12.05.84"
          }
        }
      }
    ]
  },
  {
    "today": "13.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed"
    ],
    "timeLimit": 49,
    "pay": 8,
    "expenses": 30,
    "cases": [
      {
        "person": {
          "face": 306873
        },
        "docs": {
          "passport": {
            "name": "Omar Umar",
            "id": "P-1589",
            "nation": "Obristan",
            "dob": "23.04.72",
            "exp": "10.01.84",
            "face": 306873
          },
          "permit": {
            "name": "Omar Umar",
            "id": "I-1990",
            "purpose": "Keluarga",
            "duration": "13",
            "exp": "15.08.84"
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "passport",
          "field": "exp",
          "reason": "Paspor kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 977098
        },
        "docs": {
          "passport": {
            "name": "Uma Marek",
            "id": "P-1389",
            "nation": "Antegria",
            "dob": "23.01.55",
            "exp": "14.06.84",
            "face": 977098
          },
          "permit": {
            "name": "Uma Marek",
            "id": "I-1542",
            "purpose": "Kerja",
            "duration": "9",
            "exp": "13.10.84"
          },
          "workcard": {
            "name": "Uma Marek",
            "id": "W-2023",
            "field": "Kebersihan",
            "employer": "NordWorks",
            "exp": "14.03.84",
            "face": 52170
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 510578
        },
        "docs": {
          "passport": {
            "name": "Vera Quinn",
            "id": "P-2063",
            "nation": "Obristan",
            "dob": "12.06.53",
            "exp": "16.08.84",
            "face": 510578
          },
          "permit": {
            "name": "Vera Quinn",
            "id": "I-1673",
            "purpose": "Kerja",
            "duration": "13",
            "exp": "14.05.84"
          },
          "workcard": {
            "name": "Vera Quinn",
            "id": "W-1902",
            "field": "Konstruksi",
            "employer": "HarborCo",
            "exp": "18.04.84",
            "face": 510578
          }
        }
      },
      {
        "person": {
          "face": 524830
        },
        "docs": {
          "passport": {
            "name": "Uma Costa",
            "id": "P-1407",
            "nation": "Impor",
            "dob": "13.04.61",
            "exp": "14.08.84",
            "face": 524830
          },
          "permit": {
            "name": "Uma Costa",
            "id": "I-1660",
            "purpose": "Transit",
            "duration": "12",
            "exp": "13.02.85"
          },
          "workcard": {
            "name": "Uma Costa",
            "id": "W-1960",
            "field": "Kebersihan",
            "employer": "UnionMek",
            "exp": "16.01.85",
            "face": 524830
          }
        },
        "issue": {
          "type": "bad_nation",
          "doc": "passport",
          "field": "nation",
          "reason": "Negara asal tidak diizinkan."
        }
      },
      {
        "person": {
          "face": 552775
        },
        "docs": {
          "passport": {
            "name": "Dima Voss",
            "id": "P-1979",
            "nation": "Obristan",
            "dob": "15.03.61",
            "exp": "16.03.84",
            "face": 552775
          },
          "permit": {
            "name": "Dima Voss",
            "id": "I-1473",
            "purpose": "Kunjungan",
            "duration": "3",
            "exp": "15.03.84"
          }
        }
      }
    ]
  },
  {
    "today": "14.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed"
    ],
    "timeLimit": 48,
    "pay": 8,
    "expenses": 28,
    "cases": [
      {
        "person": {
          "face": 825061
        },
        "docs": {
          "passport": {
            "name": "Wati Brun",
            "id": "P-1870",
            "nation": "United Fed",
            "dob": "06.07.74",
            "exp": "18.02.85",
            "face": 744764
          },
          "permit": {
            "name": "Wati Brun",
            "id": "I-1654",
            "purpose": "Kunjungan",
            "duration": "9",
            "exp": "14.07.84"
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "passport",
          "field": "face",
          "reason": "Foto di Paspor tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 792371
        },
        "docs": {
          "passport": {
            "name": "Putu Orlov",
            "id": "P-1769",
            "nation": "Arstotzka",
            "dob": "09.04.61",
            "exp": "05.01.84",
            "face": 792371
          },
          "permit": {
            "name": "Putu Orlov",
            "id": "I-1979",
            "purpose": "Transit",
            "duration": "7",
            "exp": "18.06.84"
          },
          "workcard": {
            "name": "Putu Orlov",
            "id": "W-2114",
            "field": "Logistik",
            "employer": "UnionMek",
            "exp": "14.09.84",
            "face": 792371
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "passport",
          "field": "exp",
          "reason": "Paspor kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 230900
        },
        "docs": {
          "permit": {
            "name": "Wati Pavel",
            "id": "I-1629",
            "purpose": "Keluarga",
            "duration": "14",
            "exp": "14.04.84"
          },
          "workcard": {
            "name": "Wati Pavel",
            "id": "W-2104",
            "field": "Logistik",
            "employer": "UnionMek",
            "exp": "16.07.84",
            "face": 230900
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 575438
        },
        "docs": {
          "passport": {
            "name": "Tono Brun",
            "id": "P-1618",
            "nation": "Antegria",
            "dob": "18.12.53",
            "exp": "19.09.84",
            "face": 575438
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 365679
        },
        "docs": {
          "passport": {
            "name": "Sari Kern",
            "id": "P-2201",
            "nation": "United Fed",
            "dob": "09.12.71",
            "exp": "19.11.84",
            "face": 365679
          },
          "permit": {
            "name": "Sari Kern",
            "id": "I-2161",
            "purpose": "Keluarga",
            "duration": "6",
            "exp": "16.12.84"
          }
        }
      }
    ]
  },
  {
    "today": "15.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed"
    ],
    "timeLimit": 47,
    "pay": 8,
    "expenses": 29,
    "cases": [
      {
        "person": {
          "face": 167813
        },
        "docs": {
          "passport": {
            "name": "Putu Garo",
            "id": "P-1654",
            "nation": "Republia",
            "dob": "05.08.69",
            "exp": "19.04.84",
            "face": 167813
          },
          "permit": {
            "name": "Putu Garo",
            "id": "I-1892",
            "purpose": "Kunjungan",
            "duration": "12",
            "exp": "17.07.84"
          }
        }
      },
      {
        "person": {
          "face": 511291
        },
        "docs": {
          "permit": {
            "name": "Bela Marek",
            "id": "I-1943",
            "purpose": "Transit",
            "duration": "3",
            "exp": "15.01.85"
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 490034
        },
        "docs": {
          "passport": {
            "name": "Yani Lorn",
            "id": "P-1538",
            "nation": "Antegria",
            "dob": "04.05.64",
            "exp": "10.08.83",
            "face": 490034
          },
          "permit": {
            "name": "Yani Lorn",
            "id": "I-1692",
            "purpose": "Keluarga",
            "duration": "12",
            "exp": "15.12.84"
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "passport",
          "field": "exp",
          "reason": "Paspor kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 225587
        },
        "docs": {
          "passport": {
            "name": "Joko Sato",
            "id": "P-2002",
            "nation": "Obristan",
            "dob": "17.08.64",
            "exp": "20.02.85",
            "face": 225587
          },
          "permit": {
            "name": "Joko Sato",
            "id": "I-1530",
            "purpose": "Keluarga",
            "duration": "5",
            "exp": "18.04.84"
          }
        }
      },
      {
        "person": {
          "face": 839051
        },
        "docs": {
          "passport": {
            "name": "Vera Wren",
            "id": "P-2186",
            "nation": "United Fed",
            "dob": "21.12.75",
            "exp": "15.01.85",
            "face": 839051
          },
          "permit": {
            "name": "Ira Yuri",
            "id": "I-1357",
            "purpose": "Kerja",
            "duration": "2",
            "exp": "19.01.85"
          },
          "workcard": {
            "name": "Vera Wren",
            "id": "W-1987",
            "field": "Logistik",
            "employer": "UnionMek",
            "exp": "15.12.84",
            "face": 839051
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      }
    ]
  },
  {
    "today": "16.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed"
    ],
    "timeLimit": 46,
    "pay": 8,
    "expenses": 30,
    "cases": [
      {
        "person": {
          "face": 525845
        },
        "docs": {
          "passport": {
            "name": "Wati Wren",
            "id": "P-1585",
            "nation": "United Fed",
            "dob": "04.11.75",
            "exp": "19.01.85",
            "face": 525845
          },
          "permit": {
            "name": "Wati Wren",
            "id": "I-1882",
            "purpose": "Kerja",
            "duration": "4",
            "exp": "19.11.84"
          },
          "workcard": {
            "name": "Wati Wren",
            "id": "W-2021",
            "field": "Logistik",
            "employer": "UnionMek",
            "exp": "18.10.84",
            "face": 170460
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 319189
        },
        "docs": {
          "passport": {
            "name": "Hadi Yuri",
            "id": "P-1544",
            "nation": "Kolechia",
            "dob": "08.03.69",
            "exp": "21.07.84",
            "face": 319189
          },
          "permit": {
            "name": "Hadi Yuri",
            "id": "I-2020",
            "purpose": "Studi",
            "duration": "7",
            "exp": "16.09.84"
          },
          "workcard": {
            "name": "Hadi Yuri",
            "id": "W-1626",
            "field": "Konstruksi",
            "employer": "NordWorks",
            "exp": "18.09.84",
            "face": 319189
          }
        },
        "issue": {
          "type": "bad_nation",
          "doc": "passport",
          "field": "nation",
          "reason": "Negara asal tidak diizinkan."
        }
      },
      {
        "person": {
          "face": 46623
        },
        "docs": {
          "passport": {
            "name": "Ari Dorin",
            "id": "P-1518",
            "nation": "Obristan",
            "dob": "27.01.44",
            "exp": "16.06.84",
            "face": 46623
          },
          "permit": {
            "name": "Ari Dorin",
            "id": "I-1995",
            "purpose": "Keluarga",
            "duration": "12",
            "exp": "08.08.83"
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "permit",
          "field": "exp",
          "reason": "Izin Masuk kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 512512
        },
        "docs": {
          "passport": {
            "name": "Miko Wren",
            "id": "P-1488",
            "nation": "Antegria",
            "dob": "25.09.60",
            "exp": "20.04.84",
            "face": 512512
          },
          "permit": {
            "name": "Miko Wren",
            "id": "I-1415",
            "purpose": "Kerja",
            "duration": "5",
            "exp": "18.05.84"
          },
          "workcard": {
            "name": "Miko Wren",
            "id": "W-1958",
            "field": "Konstruksi",
            "employer": "HarborCo",
            "exp": "17.12.84",
            "face": 512512
          }
        }
      },
      {
        "person": {
          "face": 831347
        },
        "docs": {
          "passport": {
            "name": "Lina Ivan",
            "id": "P-2037",
            "nation": "Arstotzka",
            "dob": "13.08.69",
            "exp": "21.01.85",
            "face": 831347
          },
          "permit": {
            "name": "Lina Ivan",
            "id": "I-1649",
            "purpose": "Transit",
            "duration": "3",
            "exp": "16.12.84"
          }
        }
      }
    ]
  },
  {
    "today": "17.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed"
    ],
    "timeLimit": 50,
    "pay": 8,
    "expenses": 28,
    "cases": [
      {
        "person": {
          "face": 977893
        },
        "docs": {
          "passport": {
            "name": "Tono Nadi",
            "id": "P-1658",
            "nation": "Obristan",
            "dob": "21.05.47",
            "exp": "21.02.85",
            "face": 977893
          },
          "permit": {
            "name": "Tono Nadi",
            "id": "I-1650",
            "purpose": "Studi",
            "duration": "6",
            "exp": "20.09.84"
          }
        }
      },
      {
        "person": {
          "face": 352615
        },
        "docs": {
          "passport": {
            "name": "Yani Marek",
            "id": "P-1817",
            "nation": "United Fed",
            "dob": "08.03.48",
            "exp": "20.02.85",
            "face": 352615
          },
          "workcard": {
            "name": "Yani Marek",
            "id": "W-2065",
            "field": "Kebersihan",
            "employer": "NordWorks",
            "exp": "21.10.84",
            "face": 352615
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 327643
        },
        "docs": {
          "passport": {
            "name": "Sari Jaro",
            "id": "P-2167",
            "nation": "Impor",
            "dob": "28.02.52",
            "exp": "20.01.85",
            "face": 327643
          },
          "permit": {
            "name": "Sari Jaro",
            "id": "I-1994",
            "purpose": "Kunjungan",
            "duration": "14",
            "exp": "21.11.84"
          }
        },
        "issue": {
          "type": "bad_nation",
          "doc": "passport",
          "field": "nation",
          "reason": "Negara asal tidak diizinkan."
        }
      },
      {
        "person": {
          "face": 294916
        },
        "docs": {
          "passport": {
            "name": "Uma Jaro",
            "id": "P-2033",
            "nation": "Arstotzka",
            "dob": "24.03.68",
            "exp": "17.07.84",
            "face": 160467
          },
          "permit": {
            "name": "Uma Jaro",
            "id": "I-2017",
            "purpose": "Kunjungan",
            "duration": "2",
            "exp": "20.05.84"
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "passport",
          "field": "face",
          "reason": "Foto di Paspor tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 734187
        },
        "docs": {
          "passport": {
            "name": "Joko Adler",
            "id": "P-1885",
            "nation": "Antegria",
            "dob": "02.06.75",
            "exp": "21.03.84",
            "face": 734187
          },
          "permit": {
            "name": "Joko Adler",
            "id": "I-1394",
            "purpose": "Kunjungan",
            "duration": "2",
            "exp": "17.01.85"
          },
          "workcard": {
            "name": "Joko Adler",
            "id": "W-1934",
            "field": "Pertanian",
            "employer": "CivicLab",
            "exp": "20.11.84",
            "face": 441663
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      }
    ]
  },
  {
    "today": "18.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed"
    ],
    "timeLimit": 49,
    "pay": 8,
    "expenses": 29,
    "cases": [
      {
        "person": {
          "face": 937356
        },
        "docs": {
          "passport": {
            "name": "Yani Wren",
            "id": "P-1696",
            "nation": "Obristan",
            "dob": "13.05.44",
            "exp": "21.03.84",
            "face": 937356
          },
          "permit": {
            "name": "Yani Wren",
            "id": "I-1721",
            "purpose": "Transit",
            "duration": "3",
            "exp": "18.06.84"
          },
          "workcard": {
            "name": "Yani Wren",
            "id": "W-1519",
            "field": "Dapur",
            "employer": "NordWorks",
            "exp": "21.06.84",
            "face": 937356
          }
        }
      },
      {
        "person": {
          "face": 655770
        },
        "docs": {
          "passport": {
            "name": "Bela Adler",
            "id": "P-1718",
            "nation": "Kolechia",
            "dob": "14.02.61",
            "exp": "19.11.84",
            "face": 655770
          },
          "permit": {
            "name": "Bela Adler",
            "id": "I-1523",
            "purpose": "Keluarga",
            "duration": "3",
            "exp": "18.11.84"
          }
        },
        "issue": {
          "type": "bad_nation",
          "doc": "passport",
          "field": "nation",
          "reason": "Negara asal tidak diizinkan."
        }
      },
      {
        "person": {
          "face": 178310
        },
        "docs": {
          "passport": {
            "name": "Caro Quinn",
            "id": "P-1867",
            "nation": "Arstotzka",
            "dob": "21.06.54",
            "exp": "23.03.84",
            "face": 178310
          },
          "permit": {
            "name": "Caro Quinn",
            "id": "I-2173",
            "purpose": "Transit",
            "duration": "10",
            "exp": "22.11.84"
          },
          "workcard": {
            "name": "Caro Quinn",
            "id": "W-1955",
            "field": "Dapur",
            "employer": "BrevCorp",
            "exp": "20.02.85",
            "face": 178310
          }
        }
      },
      {
        "person": {
          "face": 40648
        },
        "docs": {
          "permit": {
            "name": "Zaki Lorn",
            "id": "I-2022",
            "purpose": "Studi",
            "duration": "2",
            "exp": "18.01.85"
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 313250
        },
        "docs": {
          "passport": {
            "name": "Ira Fenn",
            "id": "P-1881",
            "nation": "Arstotzka",
            "dob": "02.12.44",
            "exp": "22.03.84",
            "face": 313250
          },
          "permit": {
            "name": "Ira Fenn",
            "id": "I-1784",
            "purpose": "Transit",
            "duration": "11",
            "exp": "19.05.84"
          },
          "workcard": {
            "name": "Ira Fenn",
            "id": "W-1654",
            "field": "Konstruksi",
            "employer": "UnionMek",
            "exp": "18.03.84",
            "face": 313250
          }
        }
      }
    ]
  },
  {
    "today": "19.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed"
    ],
    "timeLimit": 48,
    "pay": 8,
    "expenses": 30,
    "cases": [
      {
        "person": {
          "face": 330146
        },
        "docs": {
          "passport": {
            "name": "Zaki Costa",
            "id": "P-2126",
            "nation": "Arstotzka",
            "dob": "23.10.50",
            "exp": "24.01.85",
            "face": 330146
          },
          "permit": {
            "name": "Zaki Costa",
            "id": "I-2030",
            "purpose": "Kunjungan",
            "duration": "12",
            "exp": "24.10.84"
          }
        }
      },
      {
        "person": {
          "face": 624204
        },
        "docs": {
          "passport": {
            "name": "Putu Sato",
            "id": "P-1634",
            "nation": "United Fed",
            "dob": "15.03.52",
            "exp": "22.03.84",
            "face": 624204
          },
          "permit": {
            "name": "Uma Wren",
            "id": "I-1580",
            "purpose": "Studi",
            "duration": "6",
            "exp": "24.04.84"
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 280610
        },
        "docs": {
          "passport": {
            "name": "Ira Costa",
            "id": "P-1950",
            "nation": "Republia",
            "dob": "28.12.66",
            "exp": "21.09.84",
            "face": 280610
          },
          "permit": {
            "name": "Wati Quinn",
            "id": "I-2050",
            "purpose": "Kunjungan",
            "duration": "10",
            "exp": "23.11.84"
          },
          "workcard": {
            "name": "Ira Costa",
            "id": "W-2036",
            "field": "Dapur",
            "employer": "BrevCorp",
            "exp": "23.09.84",
            "face": 280610
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 469924
        },
        "docs": {
          "passport": {
            "name": "Yani Pavel",
            "id": "P-1925",
            "nation": "Arstotzka",
            "dob": "23.09.65",
            "exp": "20.09.84",
            "face": 469924
          },
          "permit": {
            "name": "Yani Pavel",
            "id": "I-2172",
            "purpose": "Transit",
            "duration": "7",
            "exp": "19.09.84"
          }
        }
      },
      {
        "person": {
          "face": 648615
        },
        "docs": {
          "passport": {
            "name": "Wati Sato",
            "id": "P-1819",
            "nation": "Obristan",
            "dob": "04.04.44",
            "exp": "24.01.85",
            "face": 648615
          },
          "permit": {
            "name": "Wati Sato",
            "id": "I-1669",
            "purpose": "Kerja",
            "duration": "4",
            "exp": "21.06.84"
          },
          "workcard": {
            "name": "Wati Sato",
            "id": "W-2001",
            "field": "Kebersihan",
            "employer": "NordWorks",
            "exp": "20.08.84",
            "face": 648615
          }
        }
      }
    ]
  },
  {
    "today": "20.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed"
    ],
    "timeLimit": 47,
    "pay": 8,
    "expenses": 28,
    "cases": [
      {
        "person": {
          "face": 218041
        },
        "docs": {
          "passport": {
            "name": "Joko Jaro",
            "id": "P-1861",
            "nation": "Antegria",
            "dob": "02.04.41",
            "exp": "21.11.84",
            "face": 218041
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 36959
        },
        "docs": {
          "passport": {
            "name": "Tono Tarn",
            "id": "P-1613",
            "nation": "Republia",
            "dob": "01.09.61",
            "exp": "20.03.84",
            "face": 36959
          },
          "permit": {
            "name": "Putu Kern",
            "id": "I-1693",
            "purpose": "Keluarga",
            "duration": "3",
            "exp": "24.04.84"
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 942077
        },
        "docs": {
          "passport": {
            "name": "Kira Adler",
            "id": "P-2133",
            "nation": "Kolechia",
            "dob": "06.06.66",
            "exp": "24.11.84",
            "face": 942077
          },
          "permit": {
            "name": "Kira Adler",
            "id": "I-1435",
            "purpose": "Kerja",
            "duration": "5",
            "exp": "20.04.84"
          },
          "workcard": {
            "name": "Kira Adler",
            "id": "W-1725",
            "field": "Konstruksi",
            "employer": "NordWorks",
            "exp": "23.02.85",
            "face": 942077
          }
        },
        "issue": {
          "type": "bad_nation",
          "doc": "passport",
          "field": "nation",
          "reason": "Negara asal tidak diizinkan."
        }
      },
      {
        "person": {
          "face": 47697
        },
        "docs": {
          "passport": {
            "name": "Wati Brun",
            "id": "P-1672",
            "nation": "Antegria",
            "dob": "23.06.40",
            "exp": "24.03.84",
            "face": 47697
          },
          "permit": {
            "name": "Bela Jaro",
            "id": "I-1907",
            "purpose": "Transit",
            "duration": "12",
            "exp": "23.03.84"
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 199410
        },
        "docs": {
          "passport": {
            "name": "Dima Fenn",
            "id": "P-2004",
            "nation": "Republia",
            "dob": "19.07.48",
            "exp": "25.11.84",
            "face": 199410
          },
          "permit": {
            "name": "Dima Fenn",
            "id": "I-1397",
            "purpose": "Transit",
            "duration": "9",
            "exp": "24.01.85"
          }
        }
      }
    ]
  },
  {
    "today": "21.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed"
    ],
    "timeLimit": 46,
    "pay": 8,
    "expenses": 29,
    "cases": [
      {
        "person": {
          "face": 942630
        },
        "docs": {
          "passport": {
            "name": "Gita Nadi",
            "id": "P-1405",
            "nation": "Republia",
            "dob": "15.10.65",
            "exp": "26.02.85",
            "face": 942630
          },
          "permit": {
            "name": "Gita Nadi",
            "id": "I-1743",
            "purpose": "Transit",
            "duration": "7",
            "exp": "24.06.84"
          }
        }
      },
      {
        "person": {
          "face": 901582
        },
        "docs": {
          "passport": {
            "name": "Nora Adler",
            "id": "P-1625",
            "nation": "Arstotzka",
            "dob": "13.05.68",
            "exp": "21.02.85",
            "face": 901582
          },
          "permit": {
            "name": "Nora Adler",
            "id": "I-1612",
            "purpose": "Kerja",
            "duration": "4",
            "exp": "21.05.84"
          },
          "workcard": {
            "name": "Nora Adler",
            "id": "W-1512",
            "field": "Logistik",
            "employer": "UnionMek",
            "exp": "24.12.84",
            "face": 57608
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 875540
        },
        "docs": {
          "passport": {
            "name": "Hadi Quinn",
            "id": "P-1731",
            "nation": "Antegria",
            "dob": "13.10.46",
            "exp": "22.11.84",
            "face": 875540
          },
          "permit": {
            "name": "Hadi Quinn",
            "id": "I-1863",
            "purpose": "Kunjungan",
            "duration": "5",
            "exp": "26.09.84"
          }
        }
      },
      {
        "person": {
          "face": 103868
        },
        "docs": {
          "passport": {
            "name": "Zaki Costa",
            "id": "P-2158",
            "nation": "Antegria",
            "dob": "10.07.42",
            "exp": "26.06.84",
            "face": 103868
          },
          "permit": {
            "name": "Zaki Costa",
            "id": "I-1529",
            "purpose": "Kunjungan",
            "duration": "9",
            "exp": "26.09.84"
          }
        }
      },
      {
        "person": {
          "face": 586484
        },
        "docs": {
          "passport": {
            "name": "Nora Adler",
            "id": "P-1858",
            "nation": "Republia",
            "dob": "16.02.62",
            "exp": "26.06.84",
            "face": 586484
          },
          "permit": {
            "name": "Nora Adler",
            "id": "I-1953",
            "purpose": "Keluarga",
            "duration": "9",
            "exp": "22.07.84"
          }
        }
      }
    ]
  },
  {
    "today": "22.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed"
    ],
    "timeLimit": 50,
    "pay": 8,
    "expenses": 30,
    "cases": [
      {
        "person": {
          "face": 298381
        },
        "docs": {
          "permit": {
            "name": "Omar Erik",
            "id": "I-1650",
            "purpose": "Transit",
            "duration": "14",
            "exp": "26.01.85"
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 39136
        },
        "docs": {
          "passport": {
            "name": "Dima Kern",
            "id": "P-2221",
            "nation": "Republia",
            "dob": "27.12.44",
            "exp": "22.01.85",
            "face": 39136
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 757068
        },
        "docs": {
          "passport": {
            "name": "Ena Orlov",
            "id": "P-2133",
            "nation": "Republia",
            "dob": "23.07.72",
            "exp": "24.11.84",
            "face": 757068
          },
          "permit": {
            "name": "Ena Orlov",
            "id": "I-1603",
            "purpose": "Studi",
            "duration": "3",
            "exp": "23.03.84"
          }
        }
      },
      {
        "person": {
          "face": 879469
        },
        "docs": {
          "passport": {
            "name": "Putu Voss",
            "id": "P-1918",
            "nation": "Obristan",
            "dob": "08.05.71",
            "exp": "27.09.84",
            "face": 879469
          },
          "permit": {
            "name": "Omar Orlov",
            "id": "I-1720",
            "purpose": "Studi",
            "duration": "2",
            "exp": "27.01.85"
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 767497
        },
        "docs": {
          "passport": {
            "name": "Miko Pavel",
            "id": "P-1504",
            "nation": "Antegria",
            "dob": "01.06.61",
            "exp": "25.06.84",
            "face": 767497
          },
          "permit": {
            "name": "Miko Pavel",
            "id": "I-1459",
            "purpose": "Transit",
            "duration": "8",
            "exp": "24.08.84"
          }
        }
      }
    ]
  },
  {
    "today": "23.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work"
    ],
    "timeLimit": 47,
    "pay": 8,
    "expenses": 30,
    "cases": [
      {
        "person": {
          "face": 707325
        },
        "docs": {
          "passport": {
            "name": "Hadi Quinn",
            "id": "P-2207",
            "nation": "Obristan",
            "dob": "20.04.65",
            "exp": "23.06.84",
            "face": 707325
          },
          "workcard": {
            "name": "Hadi Quinn",
            "id": "W-1427",
            "field": "Kebersihan",
            "employer": "NordWorks",
            "exp": "26.02.85",
            "face": 707325
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 43860
        },
        "docs": {
          "passport": {
            "name": "Dima Hale",
            "id": "P-1379",
            "nation": "United Fed",
            "dob": "28.01.66",
            "exp": "23.12.84",
            "face": 43860
          },
          "permit": {
            "name": "Dima Hale",
            "id": "I-1806",
            "purpose": "Transit",
            "duration": "8",
            "exp": "25.09.84"
          },
          "workcard": {
            "name": "Dima Hale",
            "id": "W-1938",
            "field": "Logistik",
            "employer": "HarborCo",
            "exp": "19.10.83",
            "face": 43860
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "workcard",
          "field": "exp",
          "reason": "Kartu Kerja kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 383804
        },
        "docs": {
          "passport": {
            "name": "Wati Lorn",
            "id": "P-1610",
            "nation": "United Fed",
            "dob": "05.05.58",
            "exp": "24.01.85",
            "face": 383804
          },
          "permit": {
            "name": "Wati Lorn",
            "id": "I-2056",
            "purpose": "Kunjungan",
            "duration": "12",
            "exp": "26.03.84"
          }
        }
      },
      {
        "person": {
          "face": 895374
        },
        "docs": {
          "passport": {
            "name": "Yani Brun",
            "id": "P-1450",
            "nation": "Republia",
            "dob": "17.02.48",
            "exp": "24.12.84",
            "face": 895374
          },
          "permit": {
            "name": "Yani Brun",
            "id": "I-1629",
            "purpose": "Keluarga",
            "duration": "2",
            "exp": "25.02.85"
          }
        }
      },
      {
        "person": {
          "face": 805693
        },
        "docs": {
          "permit": {
            "name": "Lina Ivan",
            "id": "I-2125",
            "purpose": "Kerja",
            "duration": "2",
            "exp": "24.06.84"
          },
          "workcard": {
            "name": "Lina Ivan",
            "id": "W-2086",
            "field": "Konstruksi",
            "employer": "UnionMek",
            "exp": "28.02.85",
            "face": 805693
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      }
    ]
  },
  {
    "today": "24.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work"
    ],
    "timeLimit": 46,
    "pay": 8,
    "expenses": 31,
    "cases": [
      {
        "person": {
          "face": 426105
        },
        "docs": {
          "passport": {
            "name": "Miko Jaro",
            "id": "P-1563",
            "nation": "United Fed",
            "dob": "11.10.59",
            "exp": "28.05.84",
            "face": 426105
          },
          "permit": {
            "name": "Miko Jaro",
            "id": "I-1391",
            "purpose": "Studi",
            "duration": "11",
            "exp": "28.04.84"
          },
          "workcard": {
            "name": "Miko Jaro",
            "id": "W-1640",
            "field": "Kebersihan",
            "employer": "CivicLab",
            "exp": "28.10.84",
            "face": 979128
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 620641
        },
        "docs": {
          "passport": {
            "name": "Tono Quinn",
            "id": "P-1580",
            "nation": "Impor",
            "dob": "10.06.52",
            "exp": "28.02.85",
            "face": 620641
          },
          "permit": {
            "name": "Tono Quinn",
            "id": "I-1855",
            "purpose": "Keluarga",
            "duration": "10",
            "exp": "27.04.84"
          },
          "workcard": {
            "name": "Tono Quinn",
            "id": "W-1910",
            "field": "Pertanian",
            "employer": "NordWorks",
            "exp": "28.11.84",
            "face": 620641
          }
        },
        "issue": {
          "type": "bad_nation",
          "doc": "passport",
          "field": "nation",
          "reason": "Negara asal tidak diizinkan."
        }
      },
      {
        "person": {
          "face": 94716
        },
        "docs": {
          "passport": {
            "name": "Omar Quinn",
            "id": "P-2085",
            "nation": "Kolechia",
            "dob": "24.02.51",
            "exp": "25.02.85",
            "face": 94716
          },
          "permit": {
            "name": "Omar Quinn",
            "id": "I-2086",
            "purpose": "Studi",
            "duration": "4",
            "exp": "26.04.84"
          }
        },
        "issue": {
          "type": "bad_nation",
          "doc": "passport",
          "field": "nation",
          "reason": "Negara asal tidak diizinkan."
        }
      },
      {
        "person": {
          "face": 699748
        },
        "docs": {
          "passport": {
            "name": "Zaki Tarn",
            "id": "P-1696",
            "nation": "Obristan",
            "dob": "06.06.63",
            "exp": "28.04.84",
            "face": 699748
          },
          "permit": {
            "name": "Zaki Tarn",
            "id": "I-1914",
            "purpose": "Transit",
            "duration": "14",
            "exp": "27.07.84"
          }
        }
      },
      {
        "person": {
          "face": 124906
        },
        "docs": {
          "passport": {
            "name": "Lina Garo",
            "id": "P-1473",
            "nation": "Republia",
            "dob": "22.11.61",
            "exp": "27.12.84",
            "face": 124906
          },
          "permit": {
            "name": "Lina Garo",
            "id": "I-2228",
            "purpose": "Keluarga",
            "duration": "3",
            "exp": "24.10.84"
          }
        }
      }
    ]
  },
  {
    "today": "25.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work"
    ],
    "timeLimit": 45,
    "pay": 8,
    "expenses": 32,
    "cases": [
      {
        "person": {
          "face": 903133
        },
        "docs": {
          "passport": {
            "name": "Hadi Yuri",
            "id": "P-2043",
            "nation": "United Fed",
            "dob": "28.02.53",
            "exp": "28.10.84",
            "face": 903133
          },
          "permit": {
            "name": "Hadi Yuri",
            "id": "I-2120",
            "purpose": "Kerja",
            "duration": "4",
            "exp": "27.09.84"
          },
          "workcard": {
            "name": "Hadi Yuri",
            "id": "W-1903",
            "field": "Kebersihan",
            "employer": "CivicLab",
            "exp": "27.03.84",
            "face": 95701
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 41883
        },
        "docs": {
          "passport": {
            "name": "Rani Radu",
            "id": "P-1594",
            "nation": "Republia",
            "dob": "03.09.63",
            "exp": "27.06.84",
            "face": 41883
          },
          "permit": {
            "name": "Rani Radu",
            "id": "I-1523",
            "purpose": "Kunjungan",
            "duration": "8",
            "exp": "28.02.85"
          },
          "workcard": {
            "name": "Rani Radu",
            "id": "W-1802",
            "field": "Pertanian",
            "employer": "HarborCo",
            "exp": "27.09.84",
            "face": 41883
          }
        }
      },
      {
        "person": {
          "face": 851209
        },
        "docs": {
          "passport": {
            "name": "Omar Umar",
            "id": "P-1908",
            "nation": "Arstotzka",
            "dob": "23.07.42",
            "exp": "26.04.84",
            "face": 851209
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 67592
        },
        "docs": {
          "passport": {
            "name": "Vera Jaro",
            "id": "P-2247",
            "nation": "Antegria",
            "dob": "07.03.42",
            "exp": "28.02.85",
            "face": 67592
          },
          "permit": {
            "name": "Vera Jaro",
            "id": "I-2148",
            "purpose": "Kunjungan",
            "duration": "7",
            "exp": "28.02.85"
          },
          "workcard": {
            "name": "Vera Jaro",
            "id": "W-1540",
            "field": "Dapur",
            "employer": "HarborCo",
            "exp": "27.01.85",
            "face": 67592
          }
        }
      },
      {
        "person": {
          "face": 647817
        },
        "docs": {
          "passport": {
            "name": "Dima Kern",
            "id": "P-1612",
            "nation": "Antegria",
            "dob": "11.10.67",
            "exp": "22.08.83",
            "face": 647817
          },
          "permit": {
            "name": "Dima Kern",
            "id": "I-2165",
            "purpose": "Kerja",
            "duration": "10",
            "exp": "28.01.85"
          },
          "workcard": {
            "name": "Dima Kern",
            "id": "W-1802",
            "field": "Pertanian",
            "employer": "NordWorks",
            "exp": "28.01.85",
            "face": 647817
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "passport",
          "field": "exp",
          "reason": "Paspor kedaluwarsa."
        }
      }
    ]
  },
  {
    "today": "26.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work"
    ],
    "timeLimit": 44,
    "pay": 8,
    "expenses": 30,
    "cases": [
      {
        "person": {
          "face": 519035
        },
        "docs": {
          "passport": {
            "name": "Omar Fenn",
            "id": "P-1852",
            "nation": "Obristan",
            "dob": "16.12.67",
            "exp": "28.08.84",
            "face": 164811
          },
          "permit": {
            "name": "Omar Fenn",
            "id": "I-1979",
            "purpose": "Transit",
            "duration": "6",
            "exp": "28.04.84"
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "passport",
          "field": "face",
          "reason": "Foto di Paspor tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 342310
        },
        "docs": {
          "permit": {
            "name": "Lina Kern",
            "id": "I-1406",
            "purpose": "Kunjungan",
            "duration": "13",
            "exp": "27.04.84"
          },
          "workcard": {
            "name": "Lina Kern",
            "id": "W-2019",
            "field": "Manufaktur",
            "employer": "BrevCorp",
            "exp": "28.11.84",
            "face": 342310
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 9519
        },
        "docs": {
          "permit": {
            "name": "Miko Radu",
            "id": "I-2027",
            "purpose": "Studi",
            "duration": "4",
            "exp": "28.11.84"
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 229693
        },
        "docs": {
          "passport": {
            "name": "Zaki Kern",
            "id": "P-1812",
            "nation": "Arstotzka",
            "dob": "22.05.46",
            "exp": "27.12.84",
            "face": 229693
          },
          "permit": {
            "name": "Zaki Kern",
            "id": "I-1711",
            "purpose": "Keluarga",
            "duration": "3",
            "exp": "26.10.84"
          },
          "workcard": {
            "name": "Zaki Kern",
            "id": "W-1797",
            "field": "Manufaktur",
            "employer": "NordWorks",
            "exp": "28.05.84",
            "face": 229693
          }
        }
      },
      {
        "person": {
          "face": 653264
        },
        "docs": {
          "passport": {
            "name": "Caro Garo",
            "id": "P-2140",
            "nation": "Antegria",
            "dob": "04.05.64",
            "exp": "28.10.84",
            "face": 653264
          },
          "permit": {
            "name": "Caro Garo",
            "id": "I-1794",
            "purpose": "Studi",
            "duration": "13",
            "exp": "23.11.83"
          },
          "workcard": {
            "name": "Caro Garo",
            "id": "W-1517",
            "field": "Manufaktur",
            "employer": "NordWorks",
            "exp": "28.11.84",
            "face": 653264
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "permit",
          "field": "exp",
          "reason": "Izin Masuk kedaluwarsa."
        }
      }
    ]
  },
  {
    "today": "27.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work"
    ],
    "timeLimit": 48,
    "pay": 8,
    "expenses": 31,
    "cases": [
      {
        "person": {
          "face": 206103
        },
        "docs": {
          "passport": {
            "name": "Ira Kern",
            "id": "P-1402",
            "nation": "United Fed",
            "dob": "09.09.43",
            "exp": "28.05.84",
            "face": 206103
          },
          "permit": {
            "name": "Ira Kern",
            "id": "I-1794",
            "purpose": "Kerja",
            "duration": "5",
            "exp": "27.03.84"
          },
          "workcard": {
            "name": "Ira Kern",
            "id": "W-1559",
            "field": "Manufaktur",
            "employer": "BrevCorp",
            "exp": "28.12.84",
            "face": 206103
          }
        }
      },
      {
        "person": {
          "face": 259471
        },
        "docs": {
          "passport": {
            "name": "Ira Orlov",
            "id": "P-2042",
            "nation": "Impor",
            "dob": "04.07.54",
            "exp": "28.01.85",
            "face": 259471
          },
          "permit": {
            "name": "Ira Orlov",
            "id": "I-1700",
            "purpose": "Keluarga",
            "duration": "6",
            "exp": "28.04.84"
          }
        },
        "issue": {
          "type": "bad_nation",
          "doc": "passport",
          "field": "nation",
          "reason": "Negara asal tidak diizinkan."
        }
      },
      {
        "person": {
          "face": 409134
        },
        "docs": {
          "passport": {
            "name": "Gita Garo",
            "id": "P-1754",
            "nation": "Antegria",
            "dob": "20.08.70",
            "exp": "28.09.84",
            "face": 409134
          },
          "workcard": {
            "name": "Gita Garo",
            "id": "W-1431",
            "field": "Konstruksi",
            "employer": "CivicLab",
            "exp": "28.10.84",
            "face": 409134
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 829745
        },
        "docs": {
          "passport": {
            "name": "Uma Brun",
            "id": "P-2319",
            "nation": "United Fed",
            "dob": "25.04.61",
            "exp": "28.05.84",
            "face": 829745
          },
          "permit": {
            "name": "Uma Brun",
            "id": "I-2060",
            "purpose": "Kunjungan",
            "duration": "12",
            "exp": "27.01.85"
          }
        }
      },
      {
        "person": {
          "face": 680521
        },
        "docs": {
          "passport": {
            "name": "Lina Costa",
            "id": "P-1885",
            "nation": "Obristan",
            "dob": "13.03.70",
            "exp": "28.02.85",
            "face": 680521
          },
          "permit": {
            "name": "Lina Costa",
            "id": "I-2089",
            "purpose": "Kunjungan",
            "duration": "2",
            "exp": "25.11.83"
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "permit",
          "field": "exp",
          "reason": "Izin Masuk kedaluwarsa."
        }
      }
    ]
  },
  {
    "today": "28.02.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work"
    ],
    "timeLimit": 47,
    "pay": 8,
    "expenses": 32,
    "cases": [
      {
        "person": {
          "face": 504759
        },
        "docs": {
          "passport": {
            "name": "Putu Garo",
            "id": "P-2078",
            "nation": "United Fed",
            "dob": "23.12.41",
            "exp": "28.05.84",
            "face": 504759
          },
          "permit": {
            "name": "Putu Garo",
            "id": "I-2080",
            "purpose": "Keluarga",
            "duration": "6",
            "exp": "28.02.85"
          }
        }
      },
      {
        "person": {
          "face": 880026
        },
        "docs": {
          "passport": {
            "name": "Vera Pavel",
            "id": "P-1435",
            "nation": "Arstotzka",
            "dob": "18.03.61",
            "exp": "28.12.84",
            "face": 880026
          },
          "permit": {
            "name": "Hadi Radu",
            "id": "I-2149",
            "purpose": "Studi",
            "duration": "14",
            "exp": "28.09.84"
          },
          "workcard": {
            "name": "Vera Pavel",
            "id": "W-1562",
            "field": "Manufaktur",
            "employer": "BrevCorp",
            "exp": "28.11.84",
            "face": 880026
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 810706
        },
        "docs": {
          "passport": {
            "name": "Ari Erik",
            "id": "P-1864",
            "nation": "Obristan",
            "dob": "10.04.75",
            "exp": "28.05.84",
            "face": 550100
          },
          "permit": {
            "name": "Ari Erik",
            "id": "I-1432",
            "purpose": "Keluarga",
            "duration": "6",
            "exp": "28.02.85"
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "passport",
          "field": "face",
          "reason": "Foto di Paspor tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 307622
        },
        "docs": {
          "permit": {
            "name": "Ena Erik",
            "id": "I-2001",
            "purpose": "Kerja",
            "duration": "3",
            "exp": "28.07.84"
          },
          "workcard": {
            "name": "Ena Erik",
            "id": "W-1912",
            "field": "Logistik",
            "employer": "CivicLab",
            "exp": "28.04.84",
            "face": 307622
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 267191
        },
        "docs": {
          "passport": {
            "name": "Ira Costa",
            "id": "P-2015",
            "nation": "Republia",
            "dob": "08.02.45",
            "exp": "28.12.84",
            "face": 267191
          },
          "permit": {
            "name": "Ena Fenn",
            "id": "I-1704",
            "purpose": "Keluarga",
            "duration": "13",
            "exp": "28.08.84"
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      }
    ]
  },
  {
    "today": "01.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work"
    ],
    "timeLimit": 46,
    "pay": 8,
    "expenses": 30,
    "cases": [
      {
        "person": {
          "face": 956627
        },
        "docs": {
          "passport": {
            "name": "Yani Kern",
            "id": "P-1908",
            "nation": "Antegria",
            "dob": "22.07.71",
            "exp": "01.03.85",
            "face": 956627
          },
          "permit": {
            "name": "Yani Kern",
            "id": "I-1820",
            "purpose": "Studi",
            "duration": "2",
            "exp": "06.04.84"
          }
        }
      },
      {
        "person": {
          "face": 598436
        },
        "docs": {
          "passport": {
            "name": "Hadi Umar",
            "id": "P-1852",
            "nation": "Antegria",
            "dob": "10.07.45",
            "exp": "03.06.84",
            "face": 598436
          },
          "permit": {
            "name": "Hadi Umar",
            "id": "I-2205",
            "purpose": "Kerja",
            "duration": "13",
            "exp": "01.03.85"
          },
          "workcard": {
            "name": "Hadi Umar",
            "id": "W-1875",
            "field": "Logistik",
            "employer": "NordWorks",
            "exp": "04.11.84",
            "face": 598436
          }
        }
      },
      {
        "person": {
          "face": 872707
        },
        "docs": {
          "passport": {
            "name": "Ira Lorn",
            "id": "P-1512",
            "nation": "Republia",
            "dob": "23.05.53",
            "exp": "02.09.84",
            "face": 872707
          },
          "permit": {
            "name": "Ira Lorn",
            "id": "I-2170",
            "purpose": "Studi",
            "duration": "8",
            "exp": "01.08.84"
          }
        }
      },
      {
        "person": {
          "face": 153882
        },
        "docs": {
          "passport": {
            "name": "Uma Jaro",
            "id": "P-1572",
            "nation": "Obristan",
            "dob": "05.11.58",
            "exp": "01.03.85",
            "face": 153882
          },
          "permit": {
            "name": "Uma Jaro",
            "id": "I-2317",
            "purpose": "Studi",
            "duration": "8",
            "exp": "05.08.84"
          },
          "workcard": {
            "name": "Uma Jaro",
            "id": "W-1948",
            "field": "Logistik",
            "employer": "CivicLab",
            "exp": "03.11.84",
            "face": 442794
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 19143
        },
        "docs": {
          "passport": {
            "name": "Yani Orlov",
            "id": "P-1949",
            "nation": "Republia",
            "dob": "26.02.41",
            "exp": "03.12.84",
            "face": 19143
          },
          "permit": {
            "name": "Yani Orlov",
            "id": "I-1613",
            "purpose": "Keluarga",
            "duration": "6",
            "exp": "06.06.84"
          }
        }
      }
    ]
  },
  {
    "today": "02.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work"
    ],
    "timeLimit": 45,
    "pay": 8,
    "expenses": 31,
    "cases": [
      {
        "person": {
          "face": 126442
        },
        "docs": {
          "passport": {
            "name": "Zaki Yuri",
            "id": "P-2218",
            "nation": "Arstotzka",
            "dob": "16.10.59",
            "exp": "06.12.84",
            "face": 126442
          },
          "permit": {
            "name": "Zaki Yuri",
            "id": "I-1659",
            "purpose": "Studi",
            "duration": "9",
            "exp": "07.10.84"
          },
          "workcard": {
            "name": "Zaki Yuri",
            "id": "W-1771",
            "field": "Dapur",
            "employer": "UnionMek",
            "exp": "06.01.85",
            "face": 126442
          }
        }
      },
      {
        "person": {
          "face": 227667
        },
        "docs": {
          "passport": {
            "name": "Faro Dorin",
            "id": "P-1957",
            "nation": "Republia",
            "dob": "18.10.74",
            "exp": "04.01.85",
            "face": 227667
          },
          "permit": {
            "name": "Faro Dorin",
            "id": "I-2146",
            "purpose": "Transit",
            "duration": "12",
            "exp": "07.04.84"
          }
        }
      },
      {
        "person": {
          "face": 975647
        },
        "docs": {
          "passport": {
            "name": "Bela Umar",
            "id": "P-1909",
            "nation": "United Fed",
            "dob": "18.02.56",
            "exp": "04.07.84",
            "face": 975647
          },
          "permit": {
            "name": "Bela Umar",
            "id": "I-1739",
            "purpose": "Kunjungan",
            "duration": "14",
            "exp": "05.04.84"
          }
        }
      },
      {
        "person": {
          "face": 150315
        },
        "docs": {
          "passport": {
            "name": "Sari Lorn",
            "id": "P-2313",
            "nation": "Antegria",
            "dob": "20.07.74",
            "exp": "06.01.85",
            "face": 150315
          },
          "permit": {
            "name": "Sari Lorn",
            "id": "I-2052",
            "purpose": "Studi",
            "duration": "9",
            "exp": "06.04.84"
          },
          "workcard": {
            "name": "Sari Lorn",
            "id": "W-1696",
            "field": "Kebersihan",
            "employer": "CivicLab",
            "exp": "01.12.83",
            "face": 150315
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "workcard",
          "field": "exp",
          "reason": "Kartu Kerja kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 869071
        },
        "docs": {
          "passport": {
            "name": "Lina Erik",
            "id": "P-2339",
            "nation": "United Fed",
            "dob": "16.01.51",
            "exp": "05.06.84",
            "face": 364143
          },
          "permit": {
            "name": "Lina Erik",
            "id": "I-2329",
            "purpose": "Transit",
            "duration": "7",
            "exp": "05.11.84"
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "passport",
          "field": "face",
          "reason": "Foto di Paspor tidak cocok dengan pemohon."
        }
      }
    ]
  },
  {
    "today": "03.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work"
    ],
    "timeLimit": 44,
    "pay": 8,
    "expenses": 32,
    "cases": [
      {
        "person": {
          "face": 634220
        },
        "docs": {
          "passport": {
            "name": "Joko Voss",
            "id": "P-2283",
            "nation": "Antegria",
            "dob": "17.06.53",
            "exp": "04.09.84",
            "face": 634220
          },
          "permit": {
            "name": "Wati Fenn",
            "id": "I-1573",
            "purpose": "Kerja",
            "duration": "3",
            "exp": "08.08.84"
          },
          "workcard": {
            "name": "Joko Voss",
            "id": "W-2033",
            "field": "Pertanian",
            "employer": "CivicLab",
            "exp": "04.01.85",
            "face": 634220
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 681116
        },
        "docs": {
          "passport": {
            "name": "Vera Umar",
            "id": "P-2245",
            "nation": "United Fed",
            "dob": "28.12.44",
            "exp": "05.10.84",
            "face": 681116
          },
          "permit": {
            "name": "Vera Umar",
            "id": "I-1921",
            "purpose": "Transit",
            "duration": "3",
            "exp": "04.12.84"
          }
        }
      },
      {
        "person": {
          "face": 220664
        },
        "docs": {
          "passport": {
            "name": "Ena Erik",
            "id": "P-2310",
            "nation": "Republia",
            "dob": "07.03.74",
            "exp": "06.12.84",
            "face": 220664
          },
          "permit": {
            "name": "Lina Fenn",
            "id": "I-2236",
            "purpose": "Transit",
            "duration": "13",
            "exp": "07.10.84"
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 856298
        },
        "docs": {
          "permit": {
            "name": "Hadi Lorn",
            "id": "I-1486",
            "purpose": "Keluarga",
            "duration": "12",
            "exp": "06.07.84"
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 410930
        },
        "docs": {
          "passport": {
            "name": "Joko Kern",
            "id": "P-1829",
            "nation": "Obristan",
            "dob": "23.12.74",
            "exp": "05.04.84",
            "face": 410930
          },
          "permit": {
            "name": "Joko Kern",
            "id": "I-1875",
            "purpose": "Kerja",
            "duration": "3",
            "exp": "06.01.85"
          },
          "workcard": {
            "name": "Joko Kern",
            "id": "W-1509",
            "field": "Manufaktur",
            "employer": "CivicLab",
            "exp": "03.01.85",
            "face": 410930
          }
        }
      }
    ]
  },
  {
    "today": "04.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work"
    ],
    "timeLimit": 48,
    "pay": 8,
    "expenses": 30,
    "cases": [
      {
        "person": {
          "face": 549865
        },
        "docs": {
          "passport": {
            "name": "Bela Lorn",
            "id": "P-1727",
            "nation": "Kolechia",
            "dob": "03.10.75",
            "exp": "06.05.84",
            "face": 549865
          },
          "permit": {
            "name": "Bela Lorn",
            "id": "I-1802",
            "purpose": "Keluarga",
            "duration": "3",
            "exp": "07.06.84"
          }
        },
        "issue": {
          "type": "bad_nation",
          "doc": "passport",
          "field": "nation",
          "reason": "Negara asal tidak diizinkan."
        }
      },
      {
        "person": {
          "face": 220114
        },
        "docs": {
          "passport": {
            "name": "Hadi Umar",
            "id": "P-1921",
            "nation": "Obristan",
            "dob": "10.05.67",
            "exp": "04.03.85",
            "face": 220114
          },
          "permit": {
            "name": "Hadi Umar",
            "id": "I-1828",
            "purpose": "Keluarga",
            "duration": "4",
            "exp": "05.11.84"
          }
        }
      },
      {
        "person": {
          "face": 434272
        },
        "docs": {
          "passport": {
            "name": "Lina Jaro",
            "id": "P-2217",
            "nation": "Antegria",
            "dob": "04.05.66",
            "exp": "09.12.84",
            "face": 434272
          },
          "permit": {
            "name": "Lina Jaro",
            "id": "I-1689",
            "purpose": "Transit",
            "duration": "10",
            "exp": "07.03.85"
          }
        }
      },
      {
        "person": {
          "face": 127062
        },
        "docs": {
          "passport": {
            "name": "Vera Jaro",
            "id": "P-1763",
            "nation": "Antegria",
            "dob": "26.03.48",
            "exp": "04.03.85",
            "face": 127062
          },
          "permit": {
            "name": "Vera Jaro",
            "id": "I-1883",
            "purpose": "Keluarga",
            "duration": "3",
            "exp": "06.06.84"
          }
        }
      },
      {
        "person": {
          "face": 649685
        },
        "docs": {
          "passport": {
            "name": "Ena Wren",
            "id": "P-2049",
            "nation": "Obristan",
            "dob": "05.09.41",
            "exp": "08.04.84",
            "face": 649685
          },
          "permit": {
            "name": "Ena Wren",
            "id": "I-2193",
            "purpose": "Keluarga",
            "duration": "8",
            "exp": "05.04.84"
          }
        }
      }
    ]
  },
  {
    "today": "05.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "purpose_work"
    ],
    "timeLimit": 44,
    "pay": 9,
    "expenses": 34,
    "cases": [
      {
        "person": {
          "face": 163528
        },
        "docs": {
          "passport": {
            "name": "Ira Radu",
            "id": "P-2155",
            "nation": "Impor",
            "dob": "20.04.68",
            "exp": "07.01.85",
            "face": 163528
          },
          "permit": {
            "name": "Ira Radu",
            "id": "I-1899",
            "purpose": "Transit",
            "duration": "13",
            "exp": "08.01.85"
          },
          "workcard": {
            "name": "Ira Radu",
            "id": "W-2035",
            "field": "Logistik",
            "employer": "HarborCo",
            "exp": "06.06.84",
            "face": 163528
          }
        }
      },
      {
        "person": {
          "face": 450372
        },
        "docs": {
          "passport": {
            "name": "Miko Garo",
            "id": "P-1965",
            "nation": "Impor",
            "dob": "12.06.63",
            "exp": "07.01.85",
            "face": 450372
          },
          "permit": {
            "name": "Miko Garo",
            "id": "I-2309",
            "purpose": "Studi",
            "duration": "13",
            "exp": "09.03.85"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Kartu kerja tidak ada."
        }
      },
      {
        "person": {
          "face": 965044
        },
        "docs": {
          "passport": {
            "name": "Sari Dorin",
            "id": "P-1558",
            "nation": "Kolechia",
            "dob": "06.10.60",
            "exp": "08.01.85",
            "face": 965044
          },
          "permit": {
            "name": "Sari Dorin",
            "id": "I-2255",
            "purpose": "Kunjungan",
            "duration": "12",
            "exp": "08.04.84"
          },
          "workcard": {
            "name": "Sari Dorin",
            "id": "W-2080",
            "field": "Manufaktur",
            "employer": "UnionMek",
            "exp": "07.06.84",
            "face": 965044
          }
        }
      },
      {
        "person": {
          "face": 291854
        },
        "docs": {
          "passport": {
            "name": "Putu Pavel",
            "id": "P-2312",
            "nation": "Kolechia",
            "dob": "14.12.45",
            "exp": "08.03.85",
            "face": 291854
          },
          "permit": {
            "name": "Putu Pavel",
            "id": "I-2202",
            "purpose": "Keluarga",
            "duration": "11",
            "exp": "10.10.84"
          },
          "workcard": {
            "name": "Putu Pavel",
            "id": "W-1590",
            "field": "Dapur",
            "employer": "BrevCorp",
            "exp": "04.01.84",
            "face": 291854
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "workcard",
          "field": "exp",
          "reason": "Kartu Kerja kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 143365
        },
        "docs": {
          "passport": {
            "name": "Lina Kern",
            "id": "P-2113",
            "nation": "Kolechia",
            "dob": "08.05.45",
            "exp": "08.06.84",
            "face": 143365
          },
          "permit": {
            "name": "Lina Kern",
            "id": "I-1953",
            "purpose": "Kerja",
            "duration": "8",
            "exp": "05.01.85"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Tujuan kerja tetapi kartu kerja tidak ada."
        }
      }
    ]
  },
  {
    "today": "06.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "purpose_work"
    ],
    "timeLimit": 43,
    "pay": 9,
    "expenses": 35,
    "cases": [
      {
        "person": {
          "face": 823588
        },
        "docs": {
          "passport": {
            "name": "Kira Lorn",
            "id": "P-1980",
            "nation": "Republia",
            "dob": "07.09.62",
            "exp": "09.06.84",
            "face": 823588
          },
          "permit": {
            "name": "Kira Lorn",
            "id": "I-1855",
            "purpose": "Transit",
            "duration": "6",
            "exp": "06.01.85"
          },
          "workcard": {
            "name": "Kira Lorn",
            "id": "W-2106",
            "field": "Manufaktur",
            "employer": "NordWorks",
            "exp": "08.05.84",
            "face": 823588
          }
        }
      },
      {
        "person": {
          "face": 570874
        },
        "docs": {
          "permit": {
            "name": "Dima Marek",
            "id": "I-1637",
            "purpose": "Kunjungan",
            "duration": "6",
            "exp": "09.02.85"
          },
          "workcard": {
            "name": "Dima Marek",
            "id": "W-2058",
            "field": "Konstruksi",
            "employer": "NordWorks",
            "exp": "08.04.84",
            "face": 570874
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 266955
        },
        "docs": {
          "passport": {
            "name": "Yani Jaro",
            "id": "P-1590",
            "nation": "Antegria",
            "dob": "24.01.63",
            "exp": "07.06.84",
            "face": 266955
          },
          "permit": {
            "name": "Kira Marek",
            "id": "I-1741",
            "purpose": "Studi",
            "duration": "5",
            "exp": "08.08.84"
          },
          "workcard": {
            "name": "Yani Jaro",
            "id": "W-2038",
            "field": "Pertanian",
            "employer": "HarborCo",
            "exp": "10.06.84",
            "face": 266955
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 879100
        },
        "docs": {
          "passport": {
            "name": "Gita Lorn",
            "id": "P-2121",
            "nation": "Impor",
            "dob": "17.02.46",
            "exp": "09.01.85",
            "face": 879100
          },
          "permit": {
            "name": "Gita Lorn",
            "id": "I-1952",
            "purpose": "Kunjungan",
            "duration": "5",
            "exp": "09.06.84"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Kartu kerja tidak ada."
        }
      },
      {
        "person": {
          "face": 307802
        },
        "docs": {
          "passport": {
            "name": "Rani Umar",
            "id": "P-1926",
            "nation": "Obristan",
            "dob": "14.12.43",
            "exp": "07.12.84",
            "face": 307802
          },
          "permit": {
            "name": "Rani Umar",
            "id": "I-1825",
            "purpose": "Kunjungan",
            "duration": "14",
            "exp": "07.08.84"
          },
          "workcard": {
            "name": "Rani Umar",
            "id": "W-1936",
            "field": "Konstruksi",
            "employer": "NordWorks",
            "exp": "11.12.84",
            "face": 856278
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      }
    ]
  },
  {
    "today": "07.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "purpose_work"
    ],
    "timeLimit": 42,
    "pay": 9,
    "expenses": 33,
    "cases": [
      {
        "person": {
          "face": 231994
        },
        "docs": {
          "passport": {
            "name": "Lina Garo",
            "id": "P-1968",
            "nation": "United Fed",
            "dob": "12.04.51",
            "exp": "07.11.84",
            "face": 231994
          },
          "permit": {
            "name": "Lina Garo",
            "id": "I-1806",
            "purpose": "Studi",
            "duration": "6",
            "exp": "09.08.84"
          },
          "workcard": {
            "name": "Lina Garo",
            "id": "W-1725",
            "field": "Logistik",
            "employer": "CivicLab",
            "exp": "08.11.84",
            "face": 111328
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 794087
        },
        "docs": {
          "passport": {
            "name": "Gita Nadi",
            "id": "P-1899",
            "nation": "Kolechia",
            "dob": "23.08.55",
            "exp": "12.10.84",
            "face": 794087
          },
          "permit": {
            "name": "Gita Nadi",
            "id": "I-2166",
            "purpose": "Studi",
            "duration": "6",
            "exp": "09.10.84"
          },
          "workcard": {
            "name": "Gita Nadi",
            "id": "W-2306",
            "field": "Logistik",
            "employer": "NordWorks",
            "exp": "11.02.85",
            "face": 794087
          }
        }
      },
      {
        "person": {
          "face": 442057
        },
        "docs": {
          "passport": {
            "name": "Zaki Adler",
            "id": "P-1703",
            "nation": "Kolechia",
            "dob": "09.05.42",
            "exp": "11.05.84",
            "face": 442057
          },
          "permit": {
            "name": "Zaki Adler",
            "id": "I-1914",
            "purpose": "Transit",
            "duration": "8",
            "exp": "07.07.84"
          },
          "workcard": {
            "name": "Zaki Adler",
            "id": "W-2047",
            "field": "Konstruksi",
            "employer": "HarborCo",
            "exp": "11.05.84",
            "face": 442057
          }
        }
      },
      {
        "person": {
          "face": 727567
        },
        "docs": {
          "passport": {
            "name": "Ari Ivan",
            "id": "P-1925",
            "nation": "Antegria",
            "dob": "17.09.60",
            "exp": "08.09.84",
            "face": 727567
          },
          "workcard": {
            "name": "Ari Ivan",
            "id": "W-2093",
            "field": "Pertanian",
            "employer": "NordWorks",
            "exp": "10.03.85",
            "face": 727567
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 697994
        },
        "docs": {
          "passport": {
            "name": "Wati Hale",
            "id": "P-1698",
            "nation": "Antegria",
            "dob": "02.11.61",
            "exp": "09.10.84",
            "face": 697994
          },
          "permit": {
            "name": "Wati Hale",
            "id": "I-2094",
            "purpose": "Keluarga",
            "duration": "6",
            "exp": "07.06.84"
          },
          "workcard": {
            "name": "Wati Hale",
            "id": "W-1759",
            "field": "Konstruksi",
            "employer": "CivicLab",
            "exp": "09.09.84",
            "face": 697994
          }
        }
      }
    ]
  },
  {
    "today": "08.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "purpose_work"
    ],
    "timeLimit": 41,
    "pay": 9,
    "expenses": 34,
    "cases": [
      {
        "person": {
          "face": 29355
        },
        "docs": {
          "passport": {
            "name": "Dima Quinn",
            "id": "P-1527",
            "nation": "Republia",
            "dob": "03.04.53",
            "exp": "10.09.84",
            "face": 29355
          },
          "permit": {
            "name": "Dima Quinn",
            "id": "I-1632",
            "purpose": "Kunjungan",
            "duration": "9",
            "exp": "08.03.85"
          },
          "workcard": {
            "name": "Dima Quinn",
            "id": "W-2127",
            "field": "Dapur",
            "employer": "NordWorks",
            "exp": "11.09.84",
            "face": 29355
          }
        }
      },
      {
        "person": {
          "face": 630080
        },
        "docs": {
          "passport": {
            "name": "Gita Marek",
            "id": "P-2315",
            "nation": "Republia",
            "dob": "23.11.53",
            "exp": "09.07.84",
            "face": 630080
          },
          "permit": {
            "name": "Gita Marek",
            "id": "I-1986",
            "purpose": "Keluarga",
            "duration": "5",
            "exp": "13.08.84"
          },
          "workcard": {
            "name": "Gita Marek",
            "id": "W-2263",
            "field": "Dapur",
            "employer": "UnionMek",
            "exp": "10.07.84",
            "face": 630080
          }
        }
      },
      {
        "person": {
          "face": 205200
        },
        "docs": {
          "passport": {
            "name": "Wati Lorn",
            "id": "P-2047",
            "nation": "Antegria",
            "dob": "24.09.66",
            "exp": "12.10.84",
            "face": 205200
          },
          "permit": {
            "name": "Wati Lorn",
            "id": "I-1497",
            "purpose": "Studi",
            "duration": "7",
            "exp": "08.06.84"
          },
          "workcard": {
            "name": "Wati Lorn",
            "id": "W-1840",
            "field": "Logistik",
            "employer": "BrevCorp",
            "exp": "13.10.84",
            "face": 308414
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 948752
        },
        "docs": {
          "permit": {
            "name": "Putu Kern",
            "id": "I-2126",
            "purpose": "Transit",
            "duration": "8",
            "exp": "13.04.84"
          },
          "workcard": {
            "name": "Putu Kern",
            "id": "W-2291",
            "field": "Manufaktur",
            "employer": "UnionMek",
            "exp": "11.05.84",
            "face": 948752
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 127931
        },
        "docs": {
          "passport": {
            "name": "Hadi Quinn",
            "id": "P-2002",
            "nation": "Kolechia",
            "dob": "10.02.75",
            "exp": "13.04.84",
            "face": 127931
          },
          "permit": {
            "name": "Hadi Quinn",
            "id": "I-1742",
            "purpose": "Kerja",
            "duration": "4",
            "exp": "08.10.84"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Tujuan kerja tetapi kartu kerja tidak ada."
        }
      }
    ]
  },
  {
    "today": "09.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "purpose_work"
    ],
    "timeLimit": 45,
    "pay": 9,
    "expenses": 35,
    "cases": [
      {
        "person": {
          "face": 19262
        },
        "docs": {
          "passport": {
            "name": "Putu Orlov",
            "id": "P-1988",
            "nation": "Impor",
            "dob": "28.03.59",
            "exp": "10.10.84",
            "face": 19262
          },
          "permit": {
            "name": "Putu Orlov",
            "id": "I-2134",
            "purpose": "Keluarga",
            "duration": "6",
            "exp": "10.07.84"
          },
          "workcard": {
            "name": "Putu Orlov",
            "id": "W-1474",
            "field": "Manufaktur",
            "employer": "CivicLab",
            "exp": "14.05.84",
            "face": 19262
          }
        }
      },
      {
        "person": {
          "face": 736227
        },
        "docs": {
          "passport": {
            "name": "Wati Jaro",
            "id": "P-2255",
            "nation": "United Fed",
            "dob": "28.07.69",
            "exp": "11.10.84",
            "face": 736227
          },
          "permit": {
            "name": "Wati Jaro",
            "id": "I-2255",
            "purpose": "Keluarga",
            "duration": "13",
            "exp": "13.07.84"
          },
          "workcard": {
            "name": "Wati Jaro",
            "id": "W-1799",
            "field": "Manufaktur",
            "employer": "HarborCo",
            "exp": "13.11.84",
            "face": 736227
          }
        }
      },
      {
        "person": {
          "face": 770502
        },
        "docs": {
          "passport": {
            "name": "Tono Umar",
            "id": "P-2197",
            "nation": "United Fed",
            "dob": "25.09.72",
            "exp": "09.02.85",
            "face": 770502
          },
          "workcard": {
            "name": "Tono Umar",
            "id": "W-1975",
            "field": "Kebersihan",
            "employer": "NordWorks",
            "exp": "11.03.85",
            "face": 770502
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 306695
        },
        "docs": {
          "passport": {
            "name": "Omar Quinn",
            "id": "P-1856",
            "nation": "Antegria",
            "dob": "06.01.67",
            "exp": "09.09.84",
            "face": 306695
          },
          "workcard": {
            "name": "Omar Quinn",
            "id": "W-2171",
            "field": "Manufaktur",
            "employer": "BrevCorp",
            "exp": "11.04.84",
            "face": 306695
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 303922
        },
        "docs": {
          "passport": {
            "name": "Rani Costa",
            "id": "P-1583",
            "nation": "Arstotzka",
            "dob": "11.07.46",
            "exp": "13.02.85",
            "face": 303922
          },
          "permit": {
            "name": "Rani Costa",
            "id": "I-1637",
            "purpose": "Keluarga",
            "duration": "11",
            "exp": "11.04.84"
          },
          "workcard": {
            "name": "Rani Costa",
            "id": "W-2167",
            "field": "Pertanian",
            "employer": "NordWorks",
            "exp": "14.02.85",
            "face": 303922
          }
        }
      }
    ]
  },
  {
    "today": "10.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "purpose_work"
    ],
    "timeLimit": 44,
    "pay": 9,
    "expenses": 33,
    "cases": [
      {
        "person": {
          "face": 162137
        },
        "docs": {
          "passport": {
            "name": "Miko Yuri",
            "id": "P-1633",
            "nation": "Obristan",
            "dob": "07.08.64",
            "exp": "13.12.84",
            "face": 162137
          },
          "permit": {
            "name": "Miko Yuri",
            "id": "I-2319",
            "purpose": "Transit",
            "duration": "12",
            "exp": "12.07.84"
          },
          "workcard": {
            "name": "Miko Yuri",
            "id": "W-1993",
            "field": "Dapur",
            "employer": "NordWorks",
            "exp": "10.11.84",
            "face": 162137
          }
        }
      },
      {
        "person": {
          "face": 869308
        },
        "docs": {
          "passport": {
            "name": "Bela Umar",
            "id": "P-2007",
            "nation": "Obristan",
            "dob": "23.03.57",
            "exp": "14.03.85",
            "face": 869308
          },
          "permit": {
            "name": "Bela Umar",
            "id": "I-1570",
            "purpose": "Kerja",
            "duration": "7",
            "exp": "12.01.85"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Tujuan kerja tetapi kartu kerja tidak ada."
        }
      },
      {
        "person": {
          "face": 273771
        },
        "docs": {
          "passport": {
            "name": "Lina Brun",
            "id": "P-1970",
            "nation": "Impor",
            "dob": "07.07.71",
            "exp": "12.07.84",
            "face": 273771
          },
          "permit": {
            "name": "Lina Brun",
            "id": "I-1559",
            "purpose": "Kunjungan",
            "duration": "2",
            "exp": "14.01.85"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Kartu kerja tidak ada."
        }
      },
      {
        "person": {
          "face": 373660
        },
        "docs": {
          "permit": {
            "name": "Dima Wren",
            "id": "I-1818",
            "purpose": "Studi",
            "duration": "2",
            "exp": "11.07.84"
          },
          "workcard": {
            "name": "Dima Wren",
            "id": "W-1915",
            "field": "Konstruksi",
            "employer": "NordWorks",
            "exp": "13.11.84",
            "face": 373660
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 330527
        },
        "docs": {
          "passport": {
            "name": "Yani Marek",
            "id": "P-1848",
            "nation": "Obristan",
            "dob": "27.07.47",
            "exp": "14.08.84",
            "face": 330527
          },
          "permit": {
            "name": "Yani Marek",
            "id": "I-2383",
            "purpose": "Kerja",
            "duration": "5",
            "exp": "15.12.84"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Tujuan kerja tetapi kartu kerja tidak ada."
        }
      }
    ]
  },
  {
    "today": "11.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "purpose_work"
    ],
    "timeLimit": 43,
    "pay": 9,
    "expenses": 34,
    "cases": [
      {
        "person": {
          "face": 261183
        },
        "docs": {
          "passport": {
            "name": "Nora Hale",
            "id": "P-2266",
            "nation": "Republia",
            "dob": "12.08.69",
            "exp": "11.08.84",
            "face": 261183
          },
          "permit": {
            "name": "Nora Hale",
            "id": "I-2255",
            "purpose": "Studi",
            "duration": "5",
            "exp": "12.11.84"
          },
          "workcard": {
            "name": "Nora Hale",
            "id": "W-1550",
            "field": "Manufaktur",
            "employer": "NordWorks",
            "exp": "11.02.85",
            "face": 261183
          }
        }
      },
      {
        "person": {
          "face": 830761
        },
        "docs": {
          "passport": {
            "name": "Lina Voss",
            "id": "P-2110",
            "nation": "Kolechia",
            "dob": "10.08.55",
            "exp": "07.12.83",
            "face": 830761
          },
          "permit": {
            "name": "Lina Voss",
            "id": "I-2369",
            "purpose": "Studi",
            "duration": "7",
            "exp": "14.06.84"
          },
          "workcard": {
            "name": "Lina Voss",
            "id": "W-2311",
            "field": "Pertanian",
            "employer": "NordWorks",
            "exp": "11.06.84",
            "face": 830761
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "passport",
          "field": "exp",
          "reason": "Paspor kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 710164
        },
        "docs": {
          "passport": {
            "name": "Ari Adler",
            "id": "P-2119",
            "nation": "Republia",
            "dob": "28.02.44",
            "exp": "16.05.84",
            "face": 710164
          },
          "permit": {
            "name": "Ari Adler",
            "id": "I-2207",
            "purpose": "Kerja",
            "duration": "9",
            "exp": "11.10.84"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Tujuan kerja tetapi kartu kerja tidak ada."
        }
      },
      {
        "person": {
          "face": 704622
        },
        "docs": {
          "passport": {
            "name": "Tono Radu",
            "id": "P-2029",
            "nation": "Impor",
            "dob": "13.08.50",
            "exp": "13.01.85",
            "face": 704622
          },
          "permit": {
            "name": "Tono Radu",
            "id": "I-2382",
            "purpose": "Studi",
            "duration": "13",
            "exp": "12.02.85"
          },
          "workcard": {
            "name": "Tono Radu",
            "id": "W-1563",
            "field": "Kebersihan",
            "employer": "BrevCorp",
            "exp": "13.09.84",
            "face": 216756
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 881125
        },
        "docs": {
          "passport": {
            "name": "Putu Ivan",
            "id": "P-2008",
            "nation": "Antegria",
            "dob": "07.03.56",
            "exp": "13.07.84",
            "face": 881125
          },
          "permit": {
            "name": "Ira Dorin",
            "id": "I-1691",
            "purpose": "Transit",
            "duration": "9",
            "exp": "12.06.84"
          },
          "workcard": {
            "name": "Putu Ivan",
            "id": "W-2366",
            "field": "Logistik",
            "employer": "HarborCo",
            "exp": "14.11.84",
            "face": 881125
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      }
    ]
  },
  {
    "today": "12.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "purpose_work"
    ],
    "timeLimit": 42,
    "pay": 9,
    "expenses": 35,
    "cases": [
      {
        "person": {
          "face": 689346
        },
        "docs": {
          "passport": {
            "name": "Rani Pavel",
            "id": "P-2159",
            "nation": "Obristan",
            "dob": "20.08.60",
            "exp": "16.09.84",
            "face": 689346
          },
          "permit": {
            "name": "Rani Pavel",
            "id": "I-1881",
            "purpose": "Kerja",
            "duration": "11",
            "exp": "16.05.84"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Kartu kerja tidak ada."
        }
      },
      {
        "person": {
          "face": 613732
        },
        "docs": {
          "permit": {
            "name": "Miko Garo",
            "id": "I-2267",
            "purpose": "Keluarga",
            "duration": "5",
            "exp": "17.08.84"
          },
          "workcard": {
            "name": "Miko Garo",
            "id": "W-1608",
            "field": "Pertanian",
            "employer": "CivicLab",
            "exp": "13.05.84",
            "face": 613732
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 546276
        },
        "docs": {
          "passport": {
            "name": "Ena Sato",
            "id": "P-1720",
            "nation": "Obristan",
            "dob": "28.08.53",
            "exp": "16.08.84",
            "face": 546276
          },
          "permit": {
            "name": "Ena Sato",
            "id": "I-1710",
            "purpose": "Kunjungan",
            "duration": "5",
            "exp": "12.11.84"
          },
          "workcard": {
            "name": "Ena Sato",
            "id": "W-1984",
            "field": "Logistik",
            "employer": "NordWorks",
            "exp": "17.04.84",
            "face": 546276
          }
        }
      },
      {
        "person": {
          "face": 914899
        },
        "docs": {
          "passport": {
            "name": "Ira Umar",
            "id": "P-2148",
            "nation": "Kolechia",
            "dob": "27.06.63",
            "exp": "13.06.84",
            "face": 914899
          },
          "permit": {
            "name": "Lina Nadi",
            "id": "I-2254",
            "purpose": "Kunjungan",
            "duration": "7",
            "exp": "15.09.84"
          },
          "workcard": {
            "name": "Ira Umar",
            "id": "W-2322",
            "field": "Kebersihan",
            "employer": "UnionMek",
            "exp": "17.01.85",
            "face": 914899
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 161717
        },
        "docs": {
          "passport": {
            "name": "Miko Tarn",
            "id": "P-1730",
            "nation": "Kolechia",
            "dob": "04.08.40",
            "exp": "12.01.85",
            "face": 161717
          },
          "permit": {
            "name": "Miko Tarn",
            "id": "I-2297",
            "purpose": "Transit",
            "duration": "14",
            "exp": "12.05.84"
          },
          "workcard": {
            "name": "Miko Tarn",
            "id": "W-2175",
            "field": "Konstruksi",
            "employer": "HarborCo",
            "exp": "17.02.85",
            "face": 161717
          }
        }
      }
    ]
  },
  {
    "today": "13.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "purpose_work"
    ],
    "timeLimit": 41,
    "pay": 9,
    "expenses": 33,
    "cases": [
      {
        "person": {
          "face": 477179
        },
        "docs": {
          "passport": {
            "name": "Wati Lorn",
            "id": "P-2291",
            "nation": "Impor",
            "dob": "16.04.44",
            "exp": "18.08.84",
            "face": 477179
          },
          "permit": {
            "name": "Wati Lorn",
            "id": "I-1922",
            "purpose": "Transit",
            "duration": "9",
            "exp": "16.06.84"
          },
          "workcard": {
            "name": "Wati Lorn",
            "id": "W-1848",
            "field": "Konstruksi",
            "employer": "CivicLab",
            "exp": "14.02.85",
            "face": 477179
          }
        }
      },
      {
        "person": {
          "face": 19108
        },
        "docs": {
          "passport": {
            "name": "Ira Hale",
            "id": "P-1798",
            "nation": "Arstotzka",
            "dob": "18.02.74",
            "exp": "17.01.85",
            "face": 19108
          },
          "permit": {
            "name": "Ira Hale",
            "id": "I-1911",
            "purpose": "Transit",
            "duration": "13",
            "exp": "15.08.84"
          },
          "workcard": {
            "name": "Ira Hale",
            "id": "W-2344",
            "field": "Manufaktur",
            "employer": "BrevCorp",
            "exp": "18.12.84",
            "face": 794213
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 883985
        },
        "docs": {
          "passport": {
            "name": "Putu Adler",
            "id": "P-2292",
            "nation": "Obristan",
            "dob": "23.04.63",
            "exp": "16.03.85",
            "face": 883985
          },
          "permit": {
            "name": "Miko Adler",
            "id": "I-2312",
            "purpose": "Keluarga",
            "duration": "10",
            "exp": "17.12.84"
          },
          "workcard": {
            "name": "Putu Adler",
            "id": "W-1835",
            "field": "Dapur",
            "employer": "HarborCo",
            "exp": "17.05.84",
            "face": 883985
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 174029
        },
        "docs": {
          "passport": {
            "name": "Rani Erik",
            "id": "P-2027",
            "nation": "United Fed",
            "dob": "28.02.63",
            "exp": "16.08.84",
            "face": 174029
          },
          "permit": {
            "name": "Rani Erik",
            "id": "I-2067",
            "purpose": "Keluarga",
            "duration": "14",
            "exp": "17.10.84"
          },
          "workcard": {
            "name": "Rani Erik",
            "id": "W-2196",
            "field": "Pertanian",
            "employer": "CivicLab",
            "exp": "18.05.84",
            "face": 174029
          }
        }
      },
      {
        "person": {
          "face": 643134
        },
        "docs": {
          "passport": {
            "name": "Ira Orlov",
            "id": "P-2311",
            "nation": "Kolechia",
            "dob": "23.06.41",
            "exp": "15.12.84",
            "face": 643134
          },
          "workcard": {
            "name": "Ira Orlov",
            "id": "W-1898",
            "field": "Manufaktur",
            "employer": "NordWorks",
            "exp": "16.12.84",
            "face": 643134
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      }
    ]
  },
  {
    "today": "14.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "purpose_work"
    ],
    "timeLimit": 45,
    "pay": 9,
    "expenses": 34,
    "cases": [
      {
        "person": {
          "face": 341804
        },
        "docs": {
          "passport": {
            "name": "Vera Lorn",
            "id": "P-1973",
            "nation": "Obristan",
            "dob": "20.08.46",
            "exp": "19.10.84",
            "face": 341804
          },
          "permit": {
            "name": "Vera Lorn",
            "id": "I-1842",
            "purpose": "Studi",
            "duration": "14",
            "exp": "18.10.84"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Kartu kerja tidak ada."
        }
      },
      {
        "person": {
          "face": 912179
        },
        "docs": {
          "passport": {
            "name": "Gita Erik",
            "id": "P-1634",
            "nation": "United Fed",
            "dob": "24.05.74",
            "exp": "18.01.85",
            "face": 912179
          },
          "permit": {
            "name": "Gita Erik",
            "id": "I-2363",
            "purpose": "Studi",
            "duration": "11",
            "exp": "17.04.84"
          },
          "workcard": {
            "name": "Gita Erik",
            "id": "W-2319",
            "field": "Pertanian",
            "employer": "UnionMek",
            "exp": "17.10.84",
            "face": 912179
          }
        }
      },
      {
        "person": {
          "face": 690718
        },
        "docs": {
          "passport": {
            "name": "Miko Wren",
            "id": "P-2356",
            "nation": "Obristan",
            "dob": "04.06.63",
            "exp": "19.07.84",
            "face": 690718
          },
          "permit": {
            "name": "Miko Wren",
            "id": "I-2366",
            "purpose": "Keluarga",
            "duration": "6",
            "exp": "11.02.84"
          },
          "workcard": {
            "name": "Miko Wren",
            "id": "W-1942",
            "field": "Pertanian",
            "employer": "CivicLab",
            "exp": "18.05.84",
            "face": 690718
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "permit",
          "field": "exp",
          "reason": "Izin Masuk kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 917511
        },
        "docs": {
          "passport": {
            "name": "Lina Brun",
            "id": "P-1807",
            "nation": "Republia",
            "dob": "17.05.69",
            "exp": "18.11.84",
            "face": 917511
          },
          "permit": {
            "name": "Lina Brun",
            "id": "I-2026",
            "purpose": "Kunjungan",
            "duration": "11",
            "exp": "15.09.84"
          },
          "workcard": {
            "name": "Lina Brun",
            "id": "W-1891",
            "field": "Dapur",
            "employer": "BrevCorp",
            "exp": "14.02.85",
            "face": 769379
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 276874
        },
        "docs": {
          "passport": {
            "name": "Zaki Yuri",
            "id": "P-2207",
            "nation": "Republia",
            "dob": "07.06.74",
            "exp": "16.10.84",
            "face": 276874
          },
          "permit": {
            "name": "Zaki Yuri",
            "id": "I-1633",
            "purpose": "Kerja",
            "duration": "5",
            "exp": "15.07.84"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Tujuan kerja tetapi kartu kerja tidak ada."
        }
      }
    ]
  },
  {
    "today": "15.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work"
    ],
    "timeLimit": 41,
    "pay": 9,
    "expenses": 37,
    "cases": [
      {
        "person": {
          "face": 792730
        },
        "docs": {
          "passport": {
            "name": "Hadi Nadi",
            "id": "P-2128",
            "nation": "United Fed",
            "dob": "28.02.63",
            "exp": "19.12.84",
            "face": 792730
          },
          "permit": {
            "name": "Hadi Nadi",
            "id": "I-1660",
            "purpose": "Keluarga",
            "duration": "5",
            "exp": "12.12.83"
          },
          "workcard": {
            "name": "Hadi Nadi",
            "id": "W-1768",
            "field": "Logistik",
            "employer": "CivicLab",
            "exp": "15.04.84",
            "face": 792730
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "permit",
          "field": "exp",
          "reason": "Izin Masuk kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 641209
        },
        "docs": {
          "passport": {
            "name": "Hadi Garo",
            "id": "P-2277",
            "nation": "Arstotzka",
            "dob": "21.05.66",
            "exp": "17.01.85",
            "face": 641209
          },
          "permit": {
            "name": "Hadi Garo",
            "id": "I-1703",
            "purpose": "Studi",
            "duration": "10",
            "exp": "16.11.84"
          },
          "workcard": {
            "name": "Hadi Garo",
            "id": "W-1747",
            "field": "Kebersihan",
            "employer": "BrevCorp",
            "exp": "16.04.84",
            "face": 641209
          }
        }
      },
      {
        "person": {
          "face": 738382
        },
        "docs": {
          "passport": {
            "name": "Vera Dorin",
            "id": "P-1637",
            "nation": "Arstotzka",
            "dob": "21.05.73",
            "exp": "16.06.84",
            "face": 738382
          },
          "permit": {
            "name": "Vera Dorin",
            "id": "I-2004",
            "purpose": "Keluarga",
            "duration": "4",
            "exp": "12.12.83"
          },
          "workcard": {
            "name": "Vera Dorin",
            "id": "W-1579",
            "field": "Manufaktur",
            "employer": "NordWorks",
            "exp": "15.10.84",
            "face": 738382
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "permit",
          "field": "exp",
          "reason": "Izin Masuk kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 316068
        },
        "docs": {
          "passport": {
            "name": "Zaki Adler",
            "id": "P-2104",
            "nation": "Arstotzka",
            "dob": "24.05.75",
            "exp": "17.03.85",
            "face": 316068
          },
          "permit": {
            "name": "Zaki Adler",
            "id": "I-2415",
            "purpose": "Kunjungan",
            "duration": "7",
            "exp": "15.11.84"
          },
          "workcard": {
            "name": "Zaki Adler",
            "id": "W-2211",
            "field": "Manufaktur",
            "employer": "NordWorks",
            "exp": "19.12.84",
            "face": 316068
          }
        }
      },
      {
        "person": {
          "face": 216051
        },
        "docs": {
          "passport": {
            "name": "Joko Lorn",
            "id": "P-1636",
            "nation": "Obristan",
            "dob": "24.01.45",
            "exp": "20.03.85",
            "face": 216051
          },
          "permit": {
            "name": "Joko Lorn",
            "id": "I-2352",
            "purpose": "Keluarga",
            "duration": "11",
            "exp": "15.09.84"
          },
          "workcard": {
            "name": "Joko Lorn",
            "id": "W-1728",
            "field": "Logistik",
            "employer": "BrevCorp",
            "exp": "20.08.84",
            "face": 216051
          }
        }
      }
    ]
  },
  {
    "today": "16.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work"
    ],
    "timeLimit": 40,
    "pay": 9,
    "expenses": 35,
    "cases": [
      {
        "person": {
          "face": 933884
        },
        "docs": {
          "passport": {
            "name": "Gita Pavel",
            "id": "P-1725",
            "nation": "United Fed",
            "dob": "05.01.50",
            "exp": "17.03.85",
            "face": 933884
          },
          "permit": {
            "name": "Gita Pavel",
            "id": "I-1538",
            "purpose": "Keluarga",
            "duration": "2",
            "exp": "17.02.85"
          },
          "workcard": {
            "name": "Gita Pavel",
            "id": "W-2239",
            "field": "Manufaktur",
            "employer": "NordWorks",
            "exp": "18.11.84",
            "face": 933884
          }
        }
      },
      {
        "person": {
          "face": 876855
        },
        "docs": {
          "passport": {
            "name": "Joko Hale",
            "id": "P-2402",
            "nation": "Obristan",
            "dob": "20.09.66",
            "exp": "19.05.84",
            "face": 876855
          },
          "permit": {
            "name": "Joko Hale",
            "id": "I-1553",
            "purpose": "Transit",
            "duration": "10",
            "exp": "17.06.84"
          },
          "workcard": {
            "name": "Joko Hale",
            "id": "W-1521",
            "field": "Pertanian",
            "employer": "HarborCo",
            "exp": "17.02.85",
            "face": 876855
          }
        }
      },
      {
        "person": {
          "face": 932328
        },
        "docs": {
          "passport": {
            "name": "Ena Jaro",
            "id": "P-1533",
            "nation": "Antegria",
            "dob": "27.03.41",
            "exp": "21.03.85",
            "face": 932328
          },
          "permit": {
            "name": "Ena Jaro",
            "id": "I-1890",
            "purpose": "Keluarga",
            "duration": "9",
            "exp": "19.04.84"
          },
          "workcard": {
            "name": "Ena Jaro",
            "id": "W-2248",
            "field": "Manufaktur",
            "employer": "HarborCo",
            "exp": "18.06.84",
            "face": 932328
          }
        }
      },
      {
        "person": {
          "face": 333829
        },
        "docs": {
          "permit": {
            "name": "Faro Fenn",
            "id": "I-2063",
            "purpose": "Kerja",
            "duration": "6",
            "exp": "18.01.85"
          },
          "workcard": {
            "name": "Faro Fenn",
            "id": "W-2258",
            "field": "Manufaktur",
            "employer": "BrevCorp",
            "exp": "19.02.85",
            "face": 333829
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 451062
        },
        "docs": {
          "passport": {
            "name": "Lina Quinn",
            "id": "P-2425",
            "nation": "Antegria",
            "dob": "26.04.74",
            "exp": "21.04.84",
            "face": 451062
          },
          "permit": {
            "name": "Lina Quinn",
            "id": "I-1695",
            "purpose": "Kunjungan",
            "duration": "6",
            "exp": "21.04.84"
          },
          "workcard": {
            "name": "Lina Quinn",
            "id": "W-2352",
            "field": "Konstruksi",
            "employer": "BrevCorp",
            "exp": "19.11.84",
            "face": 707461
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      }
    ]
  },
  {
    "today": "17.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work"
    ],
    "timeLimit": 39,
    "pay": 9,
    "expenses": 36,
    "cases": [
      {
        "person": {
          "face": 735408
        },
        "docs": {
          "passport": {
            "name": "Uma Erik",
            "id": "P-1838",
            "nation": "Republia",
            "dob": "10.06.43",
            "exp": "21.07.84",
            "face": 735408
          },
          "permit": {
            "name": "Uma Erik",
            "id": "I-2256",
            "purpose": "Studi",
            "duration": "5",
            "exp": "17.07.84"
          },
          "workcard": {
            "name": "Uma Erik",
            "id": "W-2132",
            "field": "Manufaktur",
            "employer": "NordWorks",
            "exp": "22.10.84",
            "face": 735408
          }
        }
      },
      {
        "person": {
          "face": 896281
        },
        "docs": {
          "passport": {
            "name": "Ari Erik",
            "id": "P-2308",
            "nation": "Republia",
            "dob": "28.04.73",
            "exp": "20.04.84",
            "face": 896281
          },
          "permit": {
            "name": "Ari Erik",
            "id": "I-2306",
            "purpose": "Keluarga",
            "duration": "6",
            "exp": "21.07.84"
          },
          "workcard": {
            "name": "Ari Erik",
            "id": "W-2053",
            "field": "Dapur",
            "employer": "UnionMek",
            "exp": "17.02.85",
            "face": 896281
          }
        }
      },
      {
        "person": {
          "face": 264240
        },
        "docs": {
          "passport": {
            "name": "Vera Marek",
            "id": "P-2044",
            "nation": "Republia",
            "dob": "03.08.63",
            "exp": "17.08.84",
            "face": 264240
          },
          "permit": {
            "name": "Vera Marek",
            "id": "I-2357",
            "purpose": "Keluarga",
            "duration": "6",
            "exp": "20.12.84"
          },
          "workcard": {
            "name": "Vera Marek",
            "id": "W-2076",
            "field": "Dapur",
            "employer": "HarborCo",
            "exp": "21.04.84",
            "face": 264240
          }
        }
      },
      {
        "person": {
          "face": 661413
        },
        "docs": {
          "passport": {
            "name": "Miko Garo",
            "id": "P-1725",
            "nation": "Republia",
            "dob": "14.12.70",
            "exp": "20.09.84",
            "face": 661413
          },
          "permit": {
            "name": "Miko Garo",
            "id": "I-1783",
            "purpose": "Transit",
            "duration": "6",
            "exp": "19.08.84"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Kartu kerja tidak ada."
        }
      },
      {
        "person": {
          "face": 753571
        },
        "docs": {
          "passport": {
            "name": "Sari Hale",
            "id": "P-1564",
            "nation": "Obristan",
            "dob": "07.09.49",
            "exp": "20.11.84",
            "face": 753571
          },
          "permit": {
            "name": "Sari Hale",
            "id": "I-2228",
            "purpose": "Kunjungan",
            "duration": "7",
            "exp": "22.10.84"
          },
          "workcard": {
            "name": "Sari Hale",
            "id": "W-2246",
            "field": "Dapur",
            "employer": "CivicLab",
            "exp": "17.10.84",
            "face": 753571
          }
        }
      }
    ]
  },
  {
    "today": "18.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work"
    ],
    "timeLimit": 38,
    "pay": 9,
    "expenses": 37,
    "cases": [
      {
        "person": {
          "face": 944246
        },
        "docs": {
          "passport": {
            "name": "Lina Ivan",
            "id": "P-1653",
            "nation": "Arstotzka",
            "dob": "11.02.60",
            "exp": "21.11.84",
            "face": 944246
          },
          "permit": {
            "name": "Lina Ivan",
            "id": "I-1569",
            "purpose": "Studi",
            "duration": "13",
            "exp": "22.08.84"
          },
          "workcard": {
            "name": "Lina Ivan",
            "id": "W-1896",
            "field": "Manufaktur",
            "employer": "NordWorks",
            "exp": "19.05.84",
            "face": 500049
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 893961
        },
        "docs": {
          "passport": {
            "name": "Nora Wren",
            "id": "P-2257",
            "nation": "Antegria",
            "dob": "22.06.46",
            "exp": "19.09.84",
            "face": 893961
          },
          "permit": {
            "name": "Nora Wren",
            "id": "I-2167",
            "purpose": "Transit",
            "duration": "3",
            "exp": "22.12.84"
          },
          "workcard": {
            "name": "Nora Wren",
            "id": "W-1859",
            "field": "Logistik",
            "employer": "UnionMek",
            "exp": "21.04.84",
            "face": 893961
          }
        }
      },
      {
        "person": {
          "face": 20457
        },
        "docs": {
          "permit": {
            "name": "Vera Yuri",
            "id": "I-2357",
            "purpose": "Transit",
            "duration": "10",
            "exp": "22.04.84"
          },
          "workcard": {
            "name": "Vera Yuri",
            "id": "W-1699",
            "field": "Konstruksi",
            "employer": "BrevCorp",
            "exp": "19.07.84",
            "face": 20457
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 534112
        },
        "docs": {
          "passport": {
            "name": "Nora Nadi",
            "id": "P-1854",
            "nation": "United Fed",
            "dob": "15.08.45",
            "exp": "18.11.84",
            "face": 534112
          },
          "permit": {
            "name": "Nora Nadi",
            "id": "I-1745",
            "purpose": "Keluarga",
            "duration": "9",
            "exp": "21.10.84"
          },
          "workcard": {
            "name": "Nora Nadi",
            "id": "W-1967",
            "field": "Konstruksi",
            "employer": "CivicLab",
            "exp": "19.09.84",
            "face": 534112
          }
        }
      },
      {
        "person": {
          "face": 581736
        },
        "docs": {
          "passport": {
            "name": "Zaki Quinn",
            "id": "P-1595",
            "nation": "Arstotzka",
            "dob": "14.10.51",
            "exp": "10.01.84",
            "face": 581736
          },
          "permit": {
            "name": "Zaki Quinn",
            "id": "I-2312",
            "purpose": "Kerja",
            "duration": "5",
            "exp": "20.09.84"
          },
          "workcard": {
            "name": "Zaki Quinn",
            "id": "W-2083",
            "field": "Kebersihan",
            "employer": "NordWorks",
            "exp": "20.09.84",
            "face": 581736
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "passport",
          "field": "exp",
          "reason": "Paspor kedaluwarsa."
        }
      }
    ]
  },
  {
    "today": "19.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work"
    ],
    "timeLimit": 42,
    "pay": 9,
    "expenses": 35,
    "cases": [
      {
        "person": {
          "face": 583632
        },
        "docs": {
          "passport": {
            "name": "Rani Yuri",
            "id": "P-1595",
            "nation": "Antegria",
            "dob": "26.05.52",
            "exp": "22.06.84",
            "face": 583632
          },
          "permit": {
            "name": "Rani Yuri",
            "id": "I-2207",
            "purpose": "Kerja",
            "duration": "6",
            "exp": "24.09.84"
          },
          "workcard": {
            "name": "Rani Yuri",
            "id": "W-1911",
            "field": "Dapur",
            "employer": "CivicLab",
            "exp": "24.05.84",
            "face": 583632
          }
        }
      },
      {
        "person": {
          "face": 743515
        },
        "docs": {
          "passport": {
            "name": "Ira Costa",
            "id": "P-1949",
            "nation": "Obristan",
            "dob": "16.03.55",
            "exp": "24.02.85",
            "face": 743515
          },
          "permit": {
            "name": "Ira Costa",
            "id": "I-2230",
            "purpose": "Studi",
            "duration": "9",
            "exp": "18.09.83"
          },
          "workcard": {
            "name": "Ira Costa",
            "id": "W-1538",
            "field": "Manufaktur",
            "employer": "HarborCo",
            "exp": "20.06.84",
            "face": 743515
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "permit",
          "field": "exp",
          "reason": "Izin Masuk kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 801334
        },
        "docs": {
          "passport": {
            "name": "Hadi Orlov",
            "id": "P-2013",
            "nation": "Republia",
            "dob": "07.08.64",
            "exp": "21.05.84",
            "face": 801334
          },
          "permit": {
            "name": "Hadi Orlov",
            "id": "I-2293",
            "purpose": "Kunjungan",
            "duration": "8",
            "exp": "10.11.83"
          },
          "workcard": {
            "name": "Hadi Orlov",
            "id": "W-2073",
            "field": "Dapur",
            "employer": "NordWorks",
            "exp": "22.09.84",
            "face": 801334
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "permit",
          "field": "exp",
          "reason": "Izin Masuk kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 898512
        },
        "docs": {
          "passport": {
            "name": "Sari Brun",
            "id": "P-2264",
            "nation": "United Fed",
            "dob": "12.12.48",
            "exp": "20.10.84",
            "face": 898512
          },
          "permit": {
            "name": "Sari Brun",
            "id": "I-2411",
            "purpose": "Studi",
            "duration": "10",
            "exp": "22.04.84"
          },
          "workcard": {
            "name": "Sari Brun",
            "id": "W-2092",
            "field": "Dapur",
            "employer": "UnionMek",
            "exp": "24.06.84",
            "face": 898512
          }
        }
      },
      {
        "person": {
          "face": 181870
        },
        "docs": {
          "passport": {
            "name": "Wati Hale",
            "id": "P-1973",
            "nation": "Republia",
            "dob": "03.09.50",
            "exp": "22.11.84",
            "face": 181870
          },
          "permit": {
            "name": "Wati Hale",
            "id": "I-2288",
            "purpose": "Kunjungan",
            "duration": "9",
            "exp": "20.12.84"
          },
          "workcard": {
            "name": "Wati Hale",
            "id": "W-2044",
            "field": "Konstruksi",
            "employer": "UnionMek",
            "exp": "20.12.84",
            "face": 181870
          }
        }
      }
    ]
  },
  {
    "today": "20.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work"
    ],
    "timeLimit": 41,
    "pay": 9,
    "expenses": 36,
    "cases": [
      {
        "person": {
          "face": 933756
        },
        "docs": {
          "passport": {
            "name": "Dima Fenn",
            "id": "P-2334",
            "nation": "United Fed",
            "dob": "12.05.70",
            "exp": "25.08.84",
            "face": 933756
          },
          "workcard": {
            "name": "Dima Fenn",
            "id": "W-2220",
            "field": "Kebersihan",
            "employer": "HarborCo",
            "exp": "23.08.84",
            "face": 933756
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 410940
        },
        "docs": {
          "passport": {
            "name": "Sari Garo",
            "id": "P-2175",
            "nation": "Republia",
            "dob": "23.06.65",
            "exp": "23.04.84",
            "face": 410940
          },
          "permit": {
            "name": "Sari Garo",
            "id": "I-2222",
            "purpose": "Kunjungan",
            "duration": "9",
            "exp": "21.06.84"
          },
          "workcard": {
            "name": "Sari Garo",
            "id": "W-2109",
            "field": "Dapur",
            "employer": "HarborCo",
            "exp": "23.03.85",
            "face": 410940
          }
        }
      },
      {
        "person": {
          "face": 884002
        },
        "docs": {
          "passport": {
            "name": "Lina Fenn",
            "id": "P-1679",
            "nation": "Antegria",
            "dob": "20.08.61",
            "exp": "20.02.85",
            "face": 884002
          },
          "permit": {
            "name": "Lina Fenn",
            "id": "I-1587",
            "purpose": "Studi",
            "duration": "6",
            "exp": "25.04.84"
          },
          "workcard": {
            "name": "Lina Fenn",
            "id": "W-2354",
            "field": "Konstruksi",
            "employer": "NordWorks",
            "exp": "20.04.84",
            "face": 884002
          }
        }
      },
      {
        "person": {
          "face": 717197
        },
        "docs": {
          "passport": {
            "name": "Putu Umar",
            "id": "P-1829",
            "nation": "Republia",
            "dob": "02.06.53",
            "exp": "20.03.85",
            "face": 717197
          },
          "permit": {
            "name": "Putu Umar",
            "id": "I-2073",
            "purpose": "Kunjungan",
            "duration": "8",
            "exp": "22.10.84"
          },
          "workcard": {
            "name": "Putu Umar",
            "id": "W-1782",
            "field": "Manufaktur",
            "employer": "CivicLab",
            "exp": "21.10.84",
            "face": 717197
          }
        }
      },
      {
        "person": {
          "face": 210159
        },
        "docs": {
          "passport": {
            "name": "Ena Kern",
            "id": "P-1702",
            "nation": "United Fed",
            "dob": "25.05.58",
            "exp": "20.03.85",
            "face": 210159
          },
          "permit": {
            "name": "Ena Kern",
            "id": "I-2127",
            "purpose": "Studi",
            "duration": "8",
            "exp": "21.06.84"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Kartu kerja tidak ada."
        }
      }
    ]
  },
  {
    "today": "21.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work"
    ],
    "timeLimit": 40,
    "pay": 9,
    "expenses": 37,
    "cases": [
      {
        "person": {
          "face": 215959
        },
        "docs": {
          "passport": {
            "name": "Wati Radu",
            "id": "P-2262",
            "nation": "Republia",
            "dob": "05.03.62",
            "exp": "26.04.84",
            "face": 215959
          },
          "permit": {
            "name": "Sari Ivan",
            "id": "I-1692",
            "purpose": "Studi",
            "duration": "11",
            "exp": "26.01.85"
          },
          "workcard": {
            "name": "Wati Radu",
            "id": "W-1702",
            "field": "Dapur",
            "employer": "CivicLab",
            "exp": "21.03.85",
            "face": 215959
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 304763
        },
        "docs": {
          "passport": {
            "name": "Dima Garo",
            "id": "P-1730",
            "nation": "Antegria",
            "dob": "05.07.47",
            "exp": "22.01.85",
            "face": 304763
          },
          "permit": {
            "name": "Dima Garo",
            "id": "I-1947",
            "purpose": "Kerja",
            "duration": "10",
            "exp": "26.10.84"
          },
          "workcard": {
            "name": "Dima Garo",
            "id": "W-2056",
            "field": "Logistik",
            "employer": "BrevCorp",
            "exp": "22.06.84",
            "face": 89131
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 108279
        },
        "docs": {
          "passport": {
            "name": "Omar Yuri",
            "id": "P-1760",
            "nation": "Republia",
            "dob": "13.08.67",
            "exp": "26.08.84",
            "face": 108279
          },
          "permit": {
            "name": "Omar Yuri",
            "id": "I-2198",
            "purpose": "Keluarga",
            "duration": "14",
            "exp": "26.10.84"
          },
          "workcard": {
            "name": "Omar Yuri",
            "id": "W-2298",
            "field": "Konstruksi",
            "employer": "BrevCorp",
            "exp": "22.11.84",
            "face": 108279
          }
        }
      },
      {
        "person": {
          "face": 794755
        },
        "docs": {
          "permit": {
            "name": "Nora Adler",
            "id": "I-1786",
            "purpose": "Studi",
            "duration": "11",
            "exp": "24.02.85"
          },
          "workcard": {
            "name": "Nora Adler",
            "id": "W-1696",
            "field": "Logistik",
            "employer": "BrevCorp",
            "exp": "21.01.85",
            "face": 794755
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 136254
        },
        "docs": {
          "passport": {
            "name": "Wati Garo",
            "id": "P-2266",
            "nation": "Obristan",
            "dob": "23.07.48",
            "exp": "25.02.85",
            "face": 136254
          },
          "permit": {
            "name": "Wati Garo",
            "id": "I-1965",
            "purpose": "Transit",
            "duration": "7",
            "exp": "23.01.85"
          },
          "workcard": {
            "name": "Wati Garo",
            "id": "W-2470",
            "field": "Logistik",
            "employer": "CivicLab",
            "exp": "24.08.84",
            "face": 136254
          }
        }
      }
    ]
  },
  {
    "today": "22.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work"
    ],
    "timeLimit": 39,
    "pay": 9,
    "expenses": 35,
    "cases": [
      {
        "person": {
          "face": 582344
        },
        "docs": {
          "passport": {
            "name": "Ena Garo",
            "id": "P-2371",
            "nation": "Obristan",
            "dob": "21.01.54",
            "exp": "24.04.84",
            "face": 582344
          },
          "permit": {
            "name": "Ena Garo",
            "id": "I-1547",
            "purpose": "Transit",
            "duration": "4",
            "exp": "23.04.84"
          },
          "workcard": {
            "name": "Ena Garo",
            "id": "W-2334",
            "field": "Konstruksi",
            "employer": "BrevCorp",
            "exp": "24.03.85",
            "face": 582344
          }
        }
      },
      {
        "person": {
          "face": 6558
        },
        "docs": {
          "passport": {
            "name": "Bela Tarn",
            "id": "P-2384",
            "nation": "Republia",
            "dob": "21.10.68",
            "exp": "26.04.84",
            "face": 6558
          },
          "workcard": {
            "name": "Bela Tarn",
            "id": "W-2231",
            "field": "Dapur",
            "employer": "UnionMek",
            "exp": "25.05.84",
            "face": 6558
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 671365
        },
        "docs": {
          "passport": {
            "name": "Sari Fenn",
            "id": "P-2184",
            "nation": "Republia",
            "dob": "25.04.53",
            "exp": "22.02.85",
            "face": 671365
          },
          "permit": {
            "name": "Sari Fenn",
            "id": "I-2005",
            "purpose": "Transit",
            "duration": "3",
            "exp": "25.06.84"
          },
          "workcard": {
            "name": "Sari Fenn",
            "id": "W-2211",
            "field": "Dapur",
            "employer": "NordWorks",
            "exp": "27.01.85",
            "face": 671365
          }
        }
      },
      {
        "person": {
          "face": 661140
        },
        "docs": {
          "passport": {
            "name": "Caro Pavel",
            "id": "P-2440",
            "nation": "United Fed",
            "dob": "14.06.64",
            "exp": "26.04.84",
            "face": 661140
          },
          "permit": {
            "name": "Caro Pavel",
            "id": "I-1692",
            "purpose": "Kerja",
            "duration": "12",
            "exp": "26.01.85"
          },
          "workcard": {
            "name": "Caro Pavel",
            "id": "W-2271",
            "field": "Konstruksi",
            "employer": "CivicLab",
            "exp": "24.02.85",
            "face": 661140
          }
        }
      },
      {
        "person": {
          "face": 952885
        },
        "docs": {
          "passport": {
            "name": "Uma Wren",
            "id": "P-1998",
            "nation": "United Fed",
            "dob": "11.10.47",
            "exp": "25.11.84",
            "face": 952885
          },
          "permit": {
            "name": "Uma Wren",
            "id": "I-2289",
            "purpose": "Kunjungan",
            "duration": "10",
            "exp": "22.10.84"
          },
          "workcard": {
            "name": "Uma Wren",
            "id": "W-2457",
            "field": "Kebersihan",
            "employer": "BrevCorp",
            "exp": "23.02.85",
            "face": 952885
          }
        }
      }
    ]
  },
  {
    "today": "23.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work"
    ],
    "timeLimit": 38,
    "pay": 9,
    "expenses": 36,
    "cases": [
      {
        "person": {
          "face": 740802
        },
        "docs": {
          "passport": {
            "name": "Zaki Erik",
            "id": "P-2301",
            "nation": "United Fed",
            "dob": "18.03.68",
            "exp": "25.03.85",
            "face": 740802
          },
          "permit": {
            "name": "Zaki Erik",
            "id": "I-1735",
            "purpose": "Studi",
            "duration": "8",
            "exp": "28.03.85"
          },
          "workcard": {
            "name": "Zaki Erik",
            "id": "W-2387",
            "field": "Pertanian",
            "employer": "NordWorks",
            "exp": "27.03.85",
            "face": 740802
          }
        }
      },
      {
        "person": {
          "face": 546509
        },
        "docs": {
          "passport": {
            "name": "Omar Nadi",
            "id": "P-2022",
            "nation": "Arstotzka",
            "dob": "14.07.67",
            "exp": "24.05.84",
            "face": 546509
          },
          "permit": {
            "name": "Sari Fenn",
            "id": "I-2010",
            "purpose": "Transit",
            "duration": "11",
            "exp": "23.02.85"
          },
          "workcard": {
            "name": "Omar Nadi",
            "id": "W-1865",
            "field": "Logistik",
            "employer": "CivicLab",
            "exp": "25.08.84",
            "face": 546509
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 618401
        },
        "docs": {
          "passport": {
            "name": "Rani Yuri",
            "id": "P-1671",
            "nation": "United Fed",
            "dob": "18.06.50",
            "exp": "23.02.85",
            "face": 618401
          },
          "permit": {
            "name": "Rani Yuri",
            "id": "I-1685",
            "purpose": "Transit",
            "duration": "5",
            "exp": "21.11.83"
          },
          "workcard": {
            "name": "Rani Yuri",
            "id": "W-1614",
            "field": "Konstruksi",
            "employer": "UnionMek",
            "exp": "25.11.84",
            "face": 618401
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "permit",
          "field": "exp",
          "reason": "Izin Masuk kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 703251
        },
        "docs": {
          "passport": {
            "name": "Bela Nadi",
            "id": "P-1704",
            "nation": "Antegria",
            "dob": "18.01.66",
            "exp": "25.09.84",
            "face": 703251
          },
          "permit": {
            "name": "Bela Nadi",
            "id": "I-2217",
            "purpose": "Keluarga",
            "duration": "11",
            "exp": "16.09.83"
          },
          "workcard": {
            "name": "Bela Nadi",
            "id": "W-1974",
            "field": "Kebersihan",
            "employer": "CivicLab",
            "exp": "28.03.85",
            "face": 703251
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "permit",
          "field": "exp",
          "reason": "Izin Masuk kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 741262
        },
        "docs": {
          "passport": {
            "name": "Omar Nadi",
            "id": "P-1880",
            "nation": "Obristan",
            "dob": "13.11.73",
            "exp": "23.07.84",
            "face": 741262
          },
          "permit": {
            "name": "Omar Nadi",
            "id": "I-2443",
            "purpose": "Kerja",
            "duration": "9",
            "exp": "22.10.83"
          },
          "workcard": {
            "name": "Omar Nadi",
            "id": "W-2078",
            "field": "Konstruksi",
            "employer": "UnionMek",
            "exp": "25.07.84",
            "face": 741262
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "permit",
          "field": "exp",
          "reason": "Izin Masuk kedaluwarsa."
        }
      }
    ]
  },
  {
    "today": "24.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work"
    ],
    "timeLimit": 42,
    "pay": 9,
    "expenses": 37,
    "cases": [
      {
        "person": {
          "face": 68975
        },
        "docs": {
          "permit": {
            "name": "Yani Ivan",
            "id": "I-2089",
            "purpose": "Kunjungan",
            "duration": "3",
            "exp": "28.02.85"
          },
          "workcard": {
            "name": "Yani Ivan",
            "id": "W-1949",
            "field": "Kebersihan",
            "employer": "CivicLab",
            "exp": "28.11.84",
            "face": 68975
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 117685
        },
        "docs": {
          "passport": {
            "name": "Joko Lorn",
            "id": "P-2176",
            "nation": "United Fed",
            "dob": "27.12.60",
            "exp": "27.05.84",
            "face": 117685
          },
          "permit": {
            "name": "Joko Lorn",
            "id": "I-2041",
            "purpose": "Transit",
            "duration": "10",
            "exp": "28.07.84"
          },
          "workcard": {
            "name": "Joko Lorn",
            "id": "W-2434",
            "field": "Dapur",
            "employer": "BrevCorp",
            "exp": "26.02.85",
            "face": 117685
          }
        }
      },
      {
        "person": {
          "face": 435572
        },
        "docs": {
          "passport": {
            "name": "Zaki Dorin",
            "id": "P-1763",
            "nation": "Antegria",
            "dob": "23.06.53",
            "exp": "28.05.84",
            "face": 435572
          },
          "permit": {
            "name": "Lina Erik",
            "id": "I-2441",
            "purpose": "Transit",
            "duration": "5",
            "exp": "27.07.84"
          },
          "workcard": {
            "name": "Zaki Dorin",
            "id": "W-2079",
            "field": "Manufaktur",
            "employer": "CivicLab",
            "exp": "25.09.84",
            "face": 435572
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 730845
        },
        "docs": {
          "passport": {
            "name": "Omar Lorn",
            "id": "P-2125",
            "nation": "United Fed",
            "dob": "25.11.46",
            "exp": "25.02.85",
            "face": 730845
          },
          "permit": {
            "name": "Omar Lorn",
            "id": "I-1966",
            "purpose": "Keluarga",
            "duration": "4",
            "exp": "25.08.84"
          },
          "workcard": {
            "name": "Omar Lorn",
            "id": "W-2180",
            "field": "Manufaktur",
            "employer": "HarborCo",
            "exp": "21.09.83",
            "face": 730845
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "workcard",
          "field": "exp",
          "reason": "Kartu Kerja kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 191425
        },
        "docs": {
          "passport": {
            "name": "Caro Pavel",
            "id": "P-1751",
            "nation": "United Fed",
            "dob": "24.11.66",
            "exp": "27.02.85",
            "face": 191425
          },
          "permit": {
            "name": "Caro Pavel",
            "id": "I-1700",
            "purpose": "Kunjungan",
            "duration": "7",
            "exp": "27.04.84"
          },
          "workcard": {
            "name": "Caro Pavel",
            "id": "W-1858",
            "field": "Pertanian",
            "employer": "CivicLab",
            "exp": "28.06.84",
            "face": 191425
          }
        }
      }
    ]
  },
  {
    "today": "25.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work",
      "duration_limit"
    ],
    "timeLimit": 39,
    "pay": 10,
    "expenses": 38,
    "cases": [
      {
        "person": {
          "face": 426544
        },
        "docs": {
          "passport": {
            "name": "Wati Yuri",
            "id": "P-2416",
            "nation": "United Fed",
            "dob": "14.08.41",
            "exp": "28.06.84",
            "face": 426544
          },
          "permit": {
            "name": "Wati Yuri",
            "id": "I-1815",
            "purpose": "Studi",
            "duration": "8",
            "exp": "26.07.84"
          },
          "workcard": {
            "name": "Wati Yuri",
            "id": "W-1953",
            "field": "Dapur",
            "employer": "HarborCo",
            "exp": "25.07.84",
            "face": 426544
          }
        }
      },
      {
        "person": {
          "face": 882217
        },
        "docs": {
          "passport": {
            "name": "Caro Umar",
            "id": "P-1691",
            "nation": "United Fed",
            "dob": "27.03.58",
            "exp": "26.01.85",
            "face": 882217
          },
          "permit": {
            "name": "Caro Umar",
            "id": "I-2312",
            "purpose": "Kerja",
            "duration": "8",
            "exp": "25.09.84"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Tujuan kerja tetapi kartu kerja tidak ada."
        }
      },
      {
        "person": {
          "face": 563947
        },
        "docs": {
          "passport": {
            "name": "Omar Wren",
            "id": "P-2294",
            "nation": "Obristan",
            "dob": "28.09.64",
            "exp": "25.04.84",
            "face": 563947
          },
          "permit": {
            "name": "Omar Wren",
            "id": "I-1617",
            "purpose": "Studi",
            "duration": "10",
            "exp": "25.06.84"
          },
          "workcard": {
            "name": "Omar Wren",
            "id": "W-1730",
            "field": "Logistik",
            "employer": "HarborCo",
            "exp": "27.10.84",
            "face": 563947
          }
        }
      },
      {
        "person": {
          "face": 840144
        },
        "docs": {
          "passport": {
            "name": "Rani Brun",
            "id": "P-1777",
            "nation": "Arstotzka",
            "dob": "17.03.56",
            "exp": "25.12.84",
            "face": 840144
          },
          "permit": {
            "name": "Rani Brun",
            "id": "I-1650",
            "purpose": "Transit",
            "duration": "20",
            "exp": "27.01.85"
          },
          "workcard": {
            "name": "Rani Brun",
            "id": "W-1819",
            "field": "Kebersihan",
            "employer": "CivicLab",
            "exp": "26.05.84",
            "face": 840144
          }
        },
        "issue": {
          "type": "bad_duration",
          "doc": "permit",
          "field": "duration",
          "reason": "Durasi izin masuk melebihi 14 hari."
        }
      },
      {
        "person": {
          "face": 710341
        },
        "docs": {
          "passport": {
            "name": "Faro Dorin",
            "id": "P-1674",
            "nation": "Impor",
            "dob": "26.04.58",
            "exp": "27.04.84",
            "face": 710341
          },
          "permit": {
            "name": "Faro Dorin",
            "id": "I-1840",
            "purpose": "Studi",
            "duration": "10",
            "exp": "28.02.85"
          },
          "workcard": {
            "name": "Faro Dorin",
            "id": "W-2146",
            "field": "Dapur",
            "employer": "CivicLab",
            "exp": "25.02.85",
            "face": 710341
          }
        },
        "issue": {
          "type": "bad_nation",
          "doc": "passport",
          "field": "nation",
          "reason": "Negara asal tidak diizinkan."
        }
      },
      {
        "person": {
          "face": 700922
        },
        "docs": {
          "permit": {
            "name": "Gita Garo",
            "id": "I-2508",
            "purpose": "Kerja",
            "duration": "2",
            "exp": "27.06.84"
          },
          "workcard": {
            "name": "Gita Garo",
            "id": "W-1953",
            "field": "Konstruksi",
            "employer": "UnionMek",
            "exp": "25.09.84",
            "face": 700922
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      }
    ]
  },
  {
    "today": "26.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work",
      "duration_limit"
    ],
    "timeLimit": 38,
    "pay": 10,
    "expenses": 39,
    "cases": [
      {
        "person": {
          "face": 989271
        },
        "docs": {
          "passport": {
            "name": "Bela Sato",
            "id": "P-1669",
            "nation": "Antegria",
            "dob": "28.08.47",
            "exp": "28.11.84",
            "face": 989271
          },
          "permit": {
            "name": "Bela Sato",
            "id": "I-2103",
            "purpose": "Kunjungan",
            "duration": "6",
            "exp": "28.04.84"
          },
          "workcard": {
            "name": "Bela Sato",
            "id": "W-2131",
            "field": "Manufaktur",
            "employer": "NordWorks",
            "exp": "27.01.85",
            "face": 989271
          }
        }
      },
      {
        "person": {
          "face": 138502
        },
        "docs": {
          "passport": {
            "name": "Tono Nadi",
            "id": "P-1602",
            "nation": "Obristan",
            "dob": "05.04.40",
            "exp": "27.06.84",
            "face": 138502
          },
          "permit": {
            "name": "Tono Nadi",
            "id": "I-1782",
            "purpose": "Transit",
            "duration": "8",
            "exp": "27.02.85"
          },
          "workcard": {
            "name": "Tono Nadi",
            "id": "W-1627",
            "field": "Logistik",
            "employer": "BrevCorp",
            "exp": "28.09.84",
            "face": 138502
          }
        }
      },
      {
        "person": {
          "face": 746325
        },
        "docs": {
          "passport": {
            "name": "Nora Orlov",
            "id": "P-2117",
            "nation": "Republia",
            "dob": "26.06.75",
            "exp": "28.04.84",
            "face": 746325
          },
          "permit": {
            "name": "Nora Orlov",
            "id": "I-1843",
            "purpose": "Kunjungan",
            "duration": "4",
            "exp": "28.04.84"
          },
          "workcard": {
            "name": "Nora Orlov",
            "id": "W-1747",
            "field": "Dapur",
            "employer": "HarborCo",
            "exp": "28.11.84",
            "face": 746325
          }
        }
      },
      {
        "person": {
          "face": 192921
        },
        "docs": {
          "passport": {
            "name": "Caro Wren",
            "id": "P-2295",
            "nation": "United Fed",
            "dob": "09.10.46",
            "exp": "28.12.84",
            "face": 192921
          },
          "permit": {
            "name": "Caro Wren",
            "id": "I-1796",
            "purpose": "Studi",
            "duration": "2",
            "exp": "28.12.84"
          },
          "workcard": {
            "name": "Caro Wren",
            "id": "W-2180",
            "field": "Kebersihan",
            "employer": "NordWorks",
            "exp": "28.10.84",
            "face": 192921
          }
        }
      },
      {
        "person": {
          "face": 846578
        },
        "docs": {
          "passport": {
            "name": "Gita Kern",
            "id": "P-1725",
            "nation": "Arstotzka",
            "dob": "26.09.66",
            "exp": "27.05.84",
            "face": 846578
          },
          "permit": {
            "name": "Gita Kern",
            "id": "I-1942",
            "purpose": "Transit",
            "duration": "3",
            "exp": "26.07.84"
          },
          "workcard": {
            "name": "Gita Kern",
            "id": "W-1949",
            "field": "Konstruksi",
            "employer": "NordWorks",
            "exp": "26.01.85",
            "face": 846578
          }
        }
      },
      {
        "person": {
          "face": 736157
        },
        "docs": {
          "passport": {
            "name": "Miko Kern",
            "id": "P-2429",
            "nation": "Arstotzka",
            "dob": "27.12.51",
            "exp": "28.08.84",
            "face": 736157
          },
          "permit": {
            "name": "Miko Kern",
            "id": "I-1876",
            "purpose": "Kunjungan",
            "duration": "8",
            "exp": "27.07.84"
          },
          "workcard": {
            "name": "Miko Kern",
            "id": "W-1949",
            "field": "Konstruksi",
            "employer": "BrevCorp",
            "exp": "28.02.85",
            "face": 438334
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      }
    ]
  },
  {
    "today": "27.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work",
      "duration_limit"
    ],
    "timeLimit": 37,
    "pay": 10,
    "expenses": 40,
    "cases": [
      {
        "person": {
          "face": 635870
        },
        "docs": {
          "passport": {
            "name": "Faro Garo",
            "id": "P-2300",
            "nation": "United Fed",
            "dob": "13.06.75",
            "exp": "28.03.85",
            "face": 635870
          },
          "permit": {
            "name": "Faro Garo",
            "id": "I-1739",
            "purpose": "Transit",
            "duration": "7",
            "exp": "28.03.85"
          },
          "workcard": {
            "name": "Faro Garo",
            "id": "W-1907",
            "field": "Manufaktur",
            "employer": "CivicLab",
            "exp": "28.05.84",
            "face": 635870
          }
        }
      },
      {
        "person": {
          "face": 588614
        },
        "docs": {
          "passport": {
            "name": "Yani Jaro",
            "id": "P-2291",
            "nation": "Obristan",
            "dob": "14.07.62",
            "exp": "28.05.84",
            "face": 588614
          },
          "permit": {
            "name": "Yani Jaro",
            "id": "I-1987",
            "purpose": "Transit",
            "duration": "6",
            "exp": "28.04.84"
          },
          "workcard": {
            "name": "Yani Jaro",
            "id": "W-2115",
            "field": "Pertanian",
            "employer": "CivicLab",
            "exp": "28.10.84",
            "face": 588614
          }
        }
      },
      {
        "person": {
          "face": 523204
        },
        "docs": {
          "passport": {
            "name": "Putu Tarn",
            "id": "P-1714",
            "nation": "United Fed",
            "dob": "04.12.57",
            "exp": "27.02.85",
            "face": 523204
          },
          "permit": {
            "name": "Putu Tarn",
            "id": "I-2324",
            "purpose": "Keluarga",
            "duration": "14",
            "exp": "28.04.84"
          },
          "workcard": {
            "name": "Putu Tarn",
            "id": "W-2215",
            "field": "Dapur",
            "employer": "CivicLab",
            "exp": "28.03.85",
            "face": 523204
          }
        }
      },
      {
        "person": {
          "face": 582464
        },
        "docs": {
          "passport": {
            "name": "Zaki Adler",
            "id": "P-2252",
            "nation": "Republia",
            "dob": "19.11.58",
            "exp": "28.12.84",
            "face": 582464
          },
          "permit": {
            "name": "Zaki Adler",
            "id": "I-2502",
            "purpose": "Kunjungan",
            "duration": "4",
            "exp": "28.02.85"
          },
          "workcard": {
            "name": "Zaki Adler",
            "id": "W-2021",
            "field": "Manufaktur",
            "employer": "CivicLab",
            "exp": "28.03.85",
            "face": 582464
          }
        }
      },
      {
        "person": {
          "face": 683302
        },
        "docs": {
          "passport": {
            "name": "Faro Ivan",
            "id": "P-2065",
            "nation": "Obristan",
            "dob": "13.12.40",
            "exp": "27.02.85",
            "face": 683302
          },
          "permit": {
            "name": "Faro Ivan",
            "id": "I-2418",
            "purpose": "Keluarga",
            "duration": "6",
            "exp": "28.07.84"
          },
          "workcard": {
            "name": "Faro Ivan",
            "id": "W-2107",
            "field": "Logistik",
            "employer": "UnionMek",
            "exp": "28.11.84",
            "face": 683302
          }
        }
      },
      {
        "person": {
          "face": 157872
        },
        "docs": {
          "passport": {
            "name": "Zaki Voss",
            "id": "P-2433",
            "nation": "United Fed",
            "dob": "11.12.67",
            "exp": "28.03.85",
            "face": 157872
          },
          "permit": {
            "name": "Zaki Voss",
            "id": "I-2243",
            "purpose": "Transit",
            "duration": "7",
            "exp": "28.04.84"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Kartu kerja tidak ada."
        }
      }
    ]
  },
  {
    "today": "28.03.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work",
      "duration_limit"
    ],
    "timeLimit": 36,
    "pay": 10,
    "expenses": 38,
    "cases": [
      {
        "person": {
          "face": 601941
        },
        "docs": {
          "permit": {
            "name": "Hadi Voss",
            "id": "I-1868",
            "purpose": "Kunjungan",
            "duration": "4",
            "exp": "28.08.84"
          },
          "workcard": {
            "name": "Hadi Voss",
            "id": "W-2245",
            "field": "Pertanian",
            "employer": "NordWorks",
            "exp": "28.10.84",
            "face": 601941
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 936928
        },
        "docs": {
          "passport": {
            "name": "Bela Orlov",
            "id": "P-2005",
            "nation": "Obristan",
            "dob": "08.10.47",
            "exp": "28.10.84",
            "face": 936928
          },
          "permit": {
            "name": "Bela Orlov",
            "id": "I-1936",
            "purpose": "Studi",
            "duration": "14",
            "exp": "28.09.84"
          },
          "workcard": {
            "name": "Bela Orlov",
            "id": "W-1985",
            "field": "Logistik",
            "employer": "HarborCo",
            "exp": "28.06.84",
            "face": 936928
          }
        }
      },
      {
        "person": {
          "face": 230877
        },
        "docs": {
          "permit": {
            "name": "Gita Dorin",
            "id": "I-1985",
            "purpose": "Keluarga",
            "duration": "14",
            "exp": "28.05.84"
          },
          "workcard": {
            "name": "Gita Dorin",
            "id": "W-1643",
            "field": "Konstruksi",
            "employer": "NordWorks",
            "exp": "28.02.85",
            "face": 230877
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 701356
        },
        "docs": {
          "passport": {
            "name": "Omar Dorin",
            "id": "P-1932",
            "nation": "United Fed",
            "dob": "14.12.72",
            "exp": "28.08.84",
            "face": 701356
          },
          "permit": {
            "name": "Omar Dorin",
            "id": "I-1880",
            "purpose": "Keluarga",
            "duration": "5",
            "exp": "28.01.85"
          },
          "workcard": {
            "name": "Omar Dorin",
            "id": "W-2476",
            "field": "Pertanian",
            "employer": "HarborCo",
            "exp": "28.04.84",
            "face": 701356
          }
        }
      },
      {
        "person": {
          "face": 290798
        },
        "docs": {
          "passport": {
            "name": "Ena Hale",
            "id": "P-2269",
            "nation": "Republia",
            "dob": "08.09.58",
            "exp": "18.01.84",
            "face": 290798
          },
          "permit": {
            "name": "Ena Hale",
            "id": "I-1719",
            "purpose": "Studi",
            "duration": "9",
            "exp": "28.10.84"
          },
          "workcard": {
            "name": "Ena Hale",
            "id": "W-2279",
            "field": "Pertanian",
            "employer": "BrevCorp",
            "exp": "28.03.85",
            "face": 290798
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "passport",
          "field": "exp",
          "reason": "Paspor kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 33514
        },
        "docs": {
          "passport": {
            "name": "Uma Erik",
            "id": "P-1897",
            "nation": "Arstotzka",
            "dob": "18.07.70",
            "exp": "28.06.84",
            "face": 33514
          },
          "permit": {
            "name": "Uma Erik",
            "id": "I-2358",
            "purpose": "Studi",
            "duration": "2",
            "exp": "28.12.84"
          },
          "workcard": {
            "name": "Uma Erik",
            "id": "W-2108",
            "field": "Logistik",
            "employer": "NordWorks",
            "exp": "28.04.84",
            "face": 33514
          }
        }
      }
    ]
  },
  {
    "today": "01.04.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work",
      "duration_limit"
    ],
    "timeLimit": 40,
    "pay": 10,
    "expenses": 39,
    "cases": [
      {
        "person": {
          "face": 870224
        },
        "docs": {
          "passport": {
            "name": "Miko Tarn",
            "id": "P-2217",
            "nation": "Republia",
            "dob": "09.09.53",
            "exp": "01.02.85",
            "face": 870224
          },
          "permit": {
            "name": "Miko Tarn",
            "id": "I-2218",
            "purpose": "Kerja",
            "duration": "10",
            "exp": "04.11.84"
          },
          "workcard": {
            "name": "Miko Tarn",
            "id": "W-2079",
            "field": "Pertanian",
            "employer": "BrevCorp",
            "exp": "06.08.84",
            "face": 870224
          }
        }
      },
      {
        "person": {
          "face": 344878
        },
        "docs": {
          "passport": {
            "name": "Sari Sato",
            "id": "P-1760",
            "nation": "Kolechia",
            "dob": "11.05.42",
            "exp": "03.01.85",
            "face": 344878
          },
          "permit": {
            "name": "Sari Sato",
            "id": "I-2507",
            "purpose": "Kerja",
            "duration": "9",
            "exp": "04.08.84"
          },
          "workcard": {
            "name": "Sari Sato",
            "id": "W-2484",
            "field": "Logistik",
            "employer": "UnionMek",
            "exp": "05.07.84",
            "face": 344878
          }
        },
        "issue": {
          "type": "bad_nation",
          "doc": "passport",
          "field": "nation",
          "reason": "Negara asal tidak diizinkan."
        }
      },
      {
        "person": {
          "face": 966802
        },
        "docs": {
          "passport": {
            "name": "Dima Marek",
            "id": "P-2175",
            "nation": "Obristan",
            "dob": "12.07.73",
            "exp": "04.02.85",
            "face": 966802
          },
          "permit": {
            "name": "Dima Marek",
            "id": "I-2262",
            "purpose": "Kunjungan",
            "duration": "45",
            "exp": "06.04.85"
          },
          "workcard": {
            "name": "Dima Marek",
            "id": "W-1817",
            "field": "Kebersihan",
            "employer": "NordWorks",
            "exp": "03.04.85",
            "face": 966802
          }
        },
        "issue": {
          "type": "bad_duration",
          "doc": "permit",
          "field": "duration",
          "reason": "Durasi izin masuk melebihi 14 hari."
        }
      },
      {
        "person": {
          "face": 571682
        },
        "docs": {
          "passport": {
            "name": "Zaki Pavel",
            "id": "P-2100",
            "nation": "Antegria",
            "dob": "21.05.55",
            "exp": "03.01.85",
            "face": 571682
          },
          "permit": {
            "name": "Zaki Pavel",
            "id": "I-2153",
            "purpose": "Kunjungan",
            "duration": "11",
            "exp": "03.08.84"
          },
          "workcard": {
            "name": "Zaki Pavel",
            "id": "W-1919",
            "field": "Logistik",
            "employer": "NordWorks",
            "exp": "03.11.84",
            "face": 571682
          }
        }
      },
      {
        "person": {
          "face": 242551
        },
        "docs": {
          "passport": {
            "name": "Kira Quinn",
            "id": "P-2475",
            "nation": "Obristan",
            "dob": "13.04.66",
            "exp": "01.08.84",
            "face": 242551
          },
          "permit": {
            "name": "Kira Quinn",
            "id": "I-2219",
            "purpose": "Transit",
            "duration": "6",
            "exp": "02.09.84"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Kartu kerja tidak ada."
        }
      },
      {
        "person": {
          "face": 914755
        },
        "docs": {
          "passport": {
            "name": "Rani Costa",
            "id": "P-2147",
            "nation": "Republia",
            "dob": "19.09.60",
            "exp": "04.10.84",
            "face": 914755
          },
          "workcard": {
            "name": "Rani Costa",
            "id": "W-1929",
            "field": "Pertanian",
            "employer": "UnionMek",
            "exp": "06.08.84",
            "face": 914755
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      }
    ]
  },
  {
    "today": "02.04.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work",
      "duration_limit"
    ],
    "timeLimit": 39,
    "pay": 10,
    "expenses": 40,
    "cases": [
      {
        "person": {
          "face": 378971
        },
        "docs": {
          "passport": {
            "name": "Bela Wren",
            "id": "P-2329",
            "nation": "Republia",
            "dob": "28.03.68",
            "exp": "05.09.84",
            "face": 378971
          },
          "permit": {
            "name": "Bela Wren",
            "id": "I-1812",
            "purpose": "Kerja",
            "duration": "12",
            "exp": "02.06.84"
          },
          "workcard": {
            "name": "Bela Wren",
            "id": "W-1827",
            "field": "Konstruksi",
            "employer": "UnionMek",
            "exp": "03.10.84",
            "face": 378971
          }
        }
      },
      {
        "person": {
          "face": 685048
        },
        "docs": {
          "passport": {
            "name": "Putu Yuri",
            "id": "P-1961",
            "nation": "United Fed",
            "dob": "01.06.57",
            "exp": "02.10.84",
            "face": 685048
          },
          "permit": {
            "name": "Putu Yuri",
            "id": "I-2102",
            "purpose": "Studi",
            "duration": "12",
            "exp": "03.03.85"
          },
          "workcard": {
            "name": "Putu Yuri",
            "id": "W-2363",
            "field": "Kebersihan",
            "employer": "BrevCorp",
            "exp": "01.10.83",
            "face": 685048
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "workcard",
          "field": "exp",
          "reason": "Kartu Kerja kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 30501
        },
        "docs": {
          "passport": {
            "name": "Yani Radu",
            "id": "P-1654",
            "nation": "Republia",
            "dob": "10.03.60",
            "exp": "07.02.85",
            "face": 30501
          },
          "permit": {
            "name": "Yani Radu",
            "id": "I-2506",
            "purpose": "Keluarga",
            "duration": "4",
            "exp": "01.10.83"
          },
          "workcard": {
            "name": "Yani Radu",
            "id": "W-2450",
            "field": "Dapur",
            "employer": "BrevCorp",
            "exp": "05.11.84",
            "face": 30501
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "permit",
          "field": "exp",
          "reason": "Izin Masuk kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 826176
        },
        "docs": {
          "passport": {
            "name": "Caro Ivan",
            "id": "P-2451",
            "nation": "Obristan",
            "dob": "16.04.41",
            "exp": "05.10.84",
            "face": 826176
          },
          "permit": {
            "name": "Caro Ivan",
            "id": "I-2211",
            "purpose": "Transit",
            "duration": "6",
            "exp": "04.05.84"
          },
          "workcard": {
            "name": "Caro Ivan",
            "id": "W-2102",
            "field": "Konstruksi",
            "employer": "CivicLab",
            "exp": "03.11.84",
            "face": 826176
          }
        }
      },
      {
        "person": {
          "face": 309967
        },
        "docs": {
          "passport": {
            "name": "Ari Erik",
            "id": "P-2182",
            "nation": "United Fed",
            "dob": "28.01.57",
            "exp": "03.03.85",
            "face": 309967
          },
          "permit": {
            "name": "Ari Erik",
            "id": "I-2153",
            "purpose": "Transit",
            "duration": "12",
            "exp": "03.09.84"
          },
          "workcard": {
            "name": "Ari Erik",
            "id": "W-1927",
            "field": "Dapur",
            "employer": "UnionMek",
            "exp": "07.04.85",
            "face": 309967
          }
        }
      },
      {
        "person": {
          "face": 912425
        },
        "docs": {
          "passport": {
            "name": "Bela Dorin",
            "id": "P-1934",
            "nation": "Obristan",
            "dob": "24.03.46",
            "exp": "02.02.85",
            "face": 912425
          },
          "permit": {
            "name": "Bela Dorin",
            "id": "I-1746",
            "purpose": "Studi",
            "duration": "12",
            "exp": "02.06.84"
          },
          "workcard": {
            "name": "Bela Dorin",
            "id": "W-2166",
            "field": "Dapur",
            "employer": "HarborCo",
            "exp": "05.05.84",
            "face": 912425
          }
        }
      }
    ]
  },
  {
    "today": "03.04.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work",
      "duration_limit"
    ],
    "timeLimit": 38,
    "pay": 10,
    "expenses": 38,
    "cases": [
      {
        "person": {
          "face": 740500
        },
        "docs": {
          "passport": {
            "name": "Nora Wren",
            "id": "P-2190",
            "nation": "Kolechia",
            "dob": "18.01.60",
            "exp": "03.10.84",
            "face": 740500
          },
          "permit": {
            "name": "Nora Wren",
            "id": "I-1736",
            "purpose": "Transit",
            "duration": "9",
            "exp": "05.12.84"
          },
          "workcard": {
            "name": "Nora Wren",
            "id": "W-2412",
            "field": "Pertanian",
            "employer": "UnionMek",
            "exp": "07.06.84",
            "face": 740500
          }
        },
        "issue": {
          "type": "bad_nation",
          "doc": "passport",
          "field": "nation",
          "reason": "Negara asal tidak diizinkan."
        }
      },
      {
        "person": {
          "face": 647962
        },
        "docs": {
          "permit": {
            "name": "Tono Dorin",
            "id": "I-1942",
            "purpose": "Transit",
            "duration": "8",
            "exp": "03.02.85"
          },
          "workcard": {
            "name": "Tono Dorin",
            "id": "W-1949",
            "field": "Pertanian",
            "employer": "HarborCo",
            "exp": "07.10.84",
            "face": 647962
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 672293
        },
        "docs": {
          "passport": {
            "name": "Tono Pavel",
            "id": "P-2496",
            "nation": "Antegria",
            "dob": "24.01.40",
            "exp": "05.12.84",
            "face": 672293
          },
          "permit": {
            "name": "Tono Pavel",
            "id": "I-1907",
            "purpose": "Kerja",
            "duration": "3",
            "exp": "04.09.84"
          },
          "workcard": {
            "name": "Tono Pavel",
            "id": "W-1657",
            "field": "Konstruksi",
            "employer": "HarborCo",
            "exp": "08.11.84",
            "face": 672293
          }
        }
      },
      {
        "person": {
          "face": 186317
        },
        "docs": {
          "passport": {
            "name": "Nora Nadi",
            "id": "P-2442",
            "nation": "Republia",
            "dob": "20.12.64",
            "exp": "03.02.85",
            "face": 186317
          },
          "permit": {
            "name": "Faro Orlov",
            "id": "I-2538",
            "purpose": "Studi",
            "duration": "14",
            "exp": "05.05.84"
          },
          "workcard": {
            "name": "Nora Nadi",
            "id": "W-2039",
            "field": "Dapur",
            "employer": "UnionMek",
            "exp": "04.01.85",
            "face": 186317
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 6855
        },
        "docs": {
          "passport": {
            "name": "Tono Orlov",
            "id": "P-2164",
            "nation": "Obristan",
            "dob": "27.09.57",
            "exp": "05.01.85",
            "face": 6855
          },
          "permit": {
            "name": "Tono Orlov",
            "id": "I-2497",
            "purpose": "Kunjungan",
            "duration": "7",
            "exp": "07.06.84"
          },
          "workcard": {
            "name": "Tono Orlov",
            "id": "W-1926",
            "field": "Pertanian",
            "employer": "CivicLab",
            "exp": "04.07.84",
            "face": 6855
          }
        }
      },
      {
        "person": {
          "face": 778796
        },
        "docs": {
          "passport": {
            "name": "Ari Brun",
            "id": "P-1779",
            "nation": "Arstotzka",
            "dob": "16.04.60",
            "exp": "07.10.84",
            "face": 778796
          },
          "permit": {
            "name": "Ari Brun",
            "id": "I-1925",
            "purpose": "Kunjungan",
            "duration": "14",
            "exp": "04.11.84"
          },
          "workcard": {
            "name": "Ari Brun",
            "id": "W-2302",
            "field": "Dapur",
            "employer": "UnionMek",
            "exp": "03.03.85",
            "face": 827953
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      }
    ]
  },
  {
    "today": "04.04.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work",
      "duration_limit"
    ],
    "timeLimit": 37,
    "pay": 10,
    "expenses": 39,
    "cases": [
      {
        "person": {
          "face": 981830
        },
        "docs": {
          "passport": {
            "name": "Joko Nadi",
            "id": "P-2236",
            "nation": "Arstotzka",
            "dob": "03.08.70",
            "exp": "07.12.84",
            "face": 981830
          },
          "permit": {
            "name": "Joko Nadi",
            "id": "I-2506",
            "purpose": "Transit",
            "duration": "13",
            "exp": "07.11.84"
          },
          "workcard": {
            "name": "Joko Nadi",
            "id": "W-1936",
            "field": "Dapur",
            "employer": "NordWorks",
            "exp": "08.08.84",
            "face": 981830
          }
        }
      },
      {
        "person": {
          "face": 550911
        },
        "docs": {
          "passport": {
            "name": "Rani Marek",
            "id": "P-2068",
            "nation": "Arstotzka",
            "dob": "12.01.57",
            "exp": "06.07.84",
            "face": 550911
          },
          "permit": {
            "name": "Rani Marek",
            "id": "I-2291",
            "purpose": "Studi",
            "duration": "2",
            "exp": "04.06.84"
          },
          "workcard": {
            "name": "Rani Marek",
            "id": "W-2148",
            "field": "Konstruksi",
            "employer": "HarborCo",
            "exp": "05.11.84",
            "face": 550911
          }
        }
      },
      {
        "person": {
          "face": 96933
        },
        "docs": {
          "passport": {
            "name": "Ari Fenn",
            "id": "P-2001",
            "nation": "Republia",
            "dob": "20.06.54",
            "exp": "06.10.84",
            "face": 96933
          },
          "permit": {
            "name": "Ari Fenn",
            "id": "I-1694",
            "purpose": "Studi",
            "duration": "2",
            "exp": "08.10.84"
          },
          "workcard": {
            "name": "Ari Fenn",
            "id": "W-2511",
            "field": "Dapur",
            "employer": "HarborCo",
            "exp": "04.04.85",
            "face": 96933
          }
        }
      },
      {
        "person": {
          "face": 241898
        },
        "docs": {
          "passport": {
            "name": "Wati Tarn",
            "id": "P-2271",
            "nation": "Impor",
            "dob": "13.02.44",
            "exp": "05.05.84",
            "face": 241898
          },
          "permit": {
            "name": "Wati Tarn",
            "id": "I-1964",
            "purpose": "Kunjungan",
            "duration": "4",
            "exp": "04.01.85"
          },
          "workcard": {
            "name": "Wati Tarn",
            "id": "W-1781",
            "field": "Logistik",
            "employer": "BrevCorp",
            "exp": "04.05.84",
            "face": 241898
          }
        },
        "issue": {
          "type": "bad_nation",
          "doc": "passport",
          "field": "nation",
          "reason": "Negara asal tidak diizinkan."
        }
      },
      {
        "person": {
          "face": 505066
        },
        "docs": {
          "passport": {
            "name": "Sari Voss",
            "id": "P-2174",
            "nation": "United Fed",
            "dob": "07.05.69",
            "exp": "09.02.85",
            "face": 505066
          },
          "workcard": {
            "name": "Sari Voss",
            "id": "W-2099",
            "field": "Logistik",
            "employer": "NordWorks",
            "exp": "06.05.84",
            "face": 505066
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 879753
        },
        "docs": {
          "passport": {
            "name": "Sari Erik",
            "id": "P-2010",
            "nation": "United Fed",
            "dob": "09.06.55",
            "exp": "07.04.85",
            "face": 879753
          },
          "permit": {
            "name": "Sari Erik",
            "id": "I-1789",
            "purpose": "Studi",
            "duration": "12",
            "exp": "08.11.84"
          },
          "workcard": {
            "name": "Sari Erik",
            "id": "W-1857",
            "field": "Kebersihan",
            "employer": "BrevCorp",
            "exp": "01.02.84",
            "face": 879753
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "workcard",
          "field": "exp",
          "reason": "Kartu Kerja kedaluwarsa."
        }
      }
    ]
  },
  {
    "today": "05.04.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work",
      "duration_limit"
    ],
    "timeLimit": 36,
    "pay": 10,
    "expenses": 40,
    "cases": [
      {
        "person": {
          "face": 927884
        },
        "docs": {
          "passport": {
            "name": "Ira Costa",
            "id": "P-1914",
            "nation": "Republia",
            "dob": "03.03.50",
            "exp": "06.05.84",
            "face": 927884
          },
          "permit": {
            "name": "Ira Costa",
            "id": "I-2220",
            "purpose": "Kunjungan",
            "duration": "11",
            "exp": "07.08.84"
          },
          "workcard": {
            "name": "Ira Costa",
            "id": "W-2061",
            "field": "Manufaktur",
            "employer": "HarborCo",
            "exp": "06.05.84",
            "face": 927884
          }
        }
      },
      {
        "person": {
          "face": 335986
        },
        "docs": {
          "passport": {
            "name": "Hadi Voss",
            "id": "P-2180",
            "nation": "United Fed",
            "dob": "13.03.65",
            "exp": "06.06.84",
            "face": 335986
          },
          "permit": {
            "name": "Hadi Voss",
            "id": "I-2257",
            "purpose": "Studi",
            "duration": "11",
            "exp": "08.09.84"
          },
          "workcard": {
            "name": "Hadi Voss",
            "id": "W-1885",
            "field": "Manufaktur",
            "employer": "UnionMek",
            "exp": "06.06.84",
            "face": 335986
          }
        }
      },
      {
        "person": {
          "face": 111610
        },
        "docs": {
          "passport": {
            "name": "Dima Quinn",
            "id": "P-1666",
            "nation": "Arstotzka",
            "dob": "19.09.66",
            "exp": "05.10.84",
            "face": 111610
          },
          "permit": {
            "name": "Dima Quinn",
            "id": "I-2310",
            "purpose": "Keluarga",
            "duration": "3",
            "exp": "05.12.84"
          },
          "workcard": {
            "name": "Dima Quinn",
            "id": "W-2121",
            "field": "Pertanian",
            "employer": "HarborCo",
            "exp": "05.02.85",
            "face": 111610
          }
        }
      },
      {
        "person": {
          "face": 564687
        },
        "docs": {
          "passport": {
            "name": "Faro Orlov",
            "id": "P-1694",
            "nation": "Antegria",
            "dob": "07.10.53",
            "exp": "01.11.83",
            "face": 564687
          },
          "permit": {
            "name": "Faro Orlov",
            "id": "I-2375",
            "purpose": "Transit",
            "duration": "11",
            "exp": "09.06.84"
          },
          "workcard": {
            "name": "Faro Orlov",
            "id": "W-1878",
            "field": "Dapur",
            "employer": "BrevCorp",
            "exp": "09.09.84",
            "face": 564687
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "passport",
          "field": "exp",
          "reason": "Paspor kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 799798
        },
        "docs": {
          "passport": {
            "name": "Gita Pavel",
            "id": "P-2151",
            "nation": "Antegria",
            "dob": "01.02.49",
            "exp": "06.09.84",
            "face": 799798
          },
          "permit": {
            "name": "Gita Pavel",
            "id": "I-2446",
            "purpose": "Studi",
            "duration": "11",
            "exp": "06.02.85"
          },
          "workcard": {
            "name": "Gita Pavel",
            "id": "W-2175",
            "field": "Pertanian",
            "employer": "BrevCorp",
            "exp": "08.11.84",
            "face": 799798
          }
        }
      },
      {
        "person": {
          "face": 554403
        },
        "docs": {
          "passport": {
            "name": "Bela Marek",
            "id": "P-2475",
            "nation": "Republia",
            "dob": "17.08.40",
            "exp": "07.05.84",
            "face": 554403
          },
          "permit": {
            "name": "Bela Marek",
            "id": "I-2326",
            "purpose": "Studi",
            "duration": "10",
            "exp": "08.11.84"
          },
          "workcard": {
            "name": "Bela Marek",
            "id": "W-2565",
            "field": "Dapur",
            "employer": "HarborCo",
            "exp": "09.08.84",
            "face": 554403
          }
        }
      }
    ]
  },
  {
    "today": "06.04.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work",
      "duration_limit"
    ],
    "timeLimit": 40,
    "pay": 10,
    "expenses": 38,
    "cases": [
      {
        "person": {
          "face": 12115
        },
        "docs": {
          "passport": {
            "name": "Ena Umar",
            "id": "P-1679",
            "nation": "Antegria",
            "dob": "20.06.59",
            "exp": "09.02.85",
            "face": 12115
          },
          "permit": {
            "name": "Ena Umar",
            "id": "I-2101",
            "purpose": "Studi",
            "duration": "6",
            "exp": "06.01.85"
          },
          "workcard": {
            "name": "Ena Umar",
            "id": "W-2033",
            "field": "Konstruksi",
            "employer": "UnionMek",
            "exp": "06.02.85",
            "face": 462547
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 932447
        },
        "docs": {
          "passport": {
            "name": "Lina Brun",
            "id": "P-2503",
            "nation": "Republia",
            "dob": "22.10.43",
            "exp": "07.09.84",
            "face": 932447
          },
          "permit": {
            "name": "Lina Brun",
            "id": "I-2318",
            "purpose": "Keluarga",
            "duration": "11",
            "exp": "07.06.84"
          },
          "workcard": {
            "name": "Lina Brun",
            "id": "W-2283",
            "field": "Konstruksi",
            "employer": "BrevCorp",
            "exp": "11.09.84",
            "face": 932447
          }
        }
      },
      {
        "person": {
          "face": 456239
        },
        "docs": {
          "permit": {
            "name": "Yani Umar",
            "id": "I-2395",
            "purpose": "Keluarga",
            "duration": "11",
            "exp": "08.11.84"
          },
          "workcard": {
            "name": "Yani Umar",
            "id": "W-2458",
            "field": "Kebersihan",
            "employer": "UnionMek",
            "exp": "06.12.84",
            "face": 456239
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 188038
        },
        "docs": {
          "passport": {
            "name": "Dima Kern",
            "id": "P-2434",
            "nation": "Antegria",
            "dob": "03.12.66",
            "exp": "07.01.85",
            "face": 188038
          },
          "permit": {
            "name": "Dima Kern",
            "id": "I-2280",
            "purpose": "Studi",
            "duration": "2",
            "exp": "11.03.85"
          },
          "workcard": {
            "name": "Dima Kern",
            "id": "W-2297",
            "field": "Logistik",
            "employer": "HarborCo",
            "exp": "06.05.84",
            "face": 188038
          }
        }
      },
      {
        "person": {
          "face": 340260
        },
        "docs": {
          "passport": {
            "name": "Putu Nadi",
            "id": "P-1860",
            "nation": "Obristan",
            "dob": "19.10.41",
            "exp": "07.10.84",
            "face": 340260
          },
          "permit": {
            "name": "Putu Nadi",
            "id": "I-1927",
            "purpose": "Transit",
            "duration": "13",
            "exp": "09.06.84"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Kartu kerja tidak ada."
        }
      },
      {
        "person": {
          "face": 861609
        },
        "docs": {
          "passport": {
            "name": "Putu Umar",
            "id": "P-2555",
            "nation": "Antegria",
            "dob": "13.11.65",
            "exp": "06.01.85",
            "face": 861609
          },
          "workcard": {
            "name": "Putu Umar",
            "id": "W-2476",
            "field": "Dapur",
            "employer": "CivicLab",
            "exp": "07.03.85",
            "face": 861609
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      }
    ]
  },
  {
    "today": "07.04.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work",
      "duration_limit"
    ],
    "timeLimit": 37,
    "pay": 10,
    "expenses": 41,
    "cases": [
      {
        "person": {
          "face": 439124
        },
        "docs": {
          "permit": {
            "name": "Sari Hale",
            "id": "I-2031",
            "purpose": "Studi",
            "duration": "4",
            "exp": "09.10.84"
          },
          "workcard": {
            "name": "Sari Hale",
            "id": "W-2230",
            "field": "Konstruksi",
            "employer": "BrevCorp",
            "exp": "09.06.84",
            "face": 439124
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 145726
        },
        "docs": {
          "passport": {
            "name": "Caro Nadi",
            "id": "P-2065",
            "nation": "Arstotzka",
            "dob": "09.11.40",
            "exp": "09.03.85",
            "face": 145726
          },
          "workcard": {
            "name": "Caro Nadi",
            "id": "W-1689",
            "field": "Manufaktur",
            "employer": "CivicLab",
            "exp": "11.12.84",
            "face": 145726
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      },
      {
        "person": {
          "face": 580956
        },
        "docs": {
          "passport": {
            "name": "Sari Nadi",
            "id": "P-1793",
            "nation": "United Fed",
            "dob": "11.02.67",
            "exp": "09.01.85",
            "face": 580956
          },
          "permit": {
            "name": "Sari Nadi",
            "id": "I-1893",
            "purpose": "Kunjungan",
            "duration": "6",
            "exp": "08.03.85"
          },
          "workcard": {
            "name": "Sari Nadi",
            "id": "W-2286",
            "field": "Dapur",
            "employer": "BrevCorp",
            "exp": "10.07.84",
            "face": 580956
          }
        }
      },
      {
        "person": {
          "face": 693376
        },
        "docs": {
          "passport": {
            "name": "Ira Lorn",
            "id": "P-2150",
            "nation": "Impor",
            "dob": "21.11.61",
            "exp": "11.03.85",
            "face": 693376
          },
          "permit": {
            "name": "Ira Lorn",
            "id": "I-1738",
            "purpose": "Kunjungan",
            "duration": "14",
            "exp": "08.06.84"
          },
          "workcard": {
            "name": "Ira Lorn",
            "id": "W-1818",
            "field": "Manufaktur",
            "employer": "BrevCorp",
            "exp": "08.05.84",
            "face": 693376
          }
        },
        "issue": {
          "type": "bad_nation",
          "doc": "passport",
          "field": "nation",
          "reason": "Negara asal tidak diizinkan."
        }
      },
      {
        "person": {
          "face": 228120
        },
        "docs": {
          "passport": {
            "name": "Hadi Adler",
            "id": "P-1788",
            "nation": "Arstotzka",
            "dob": "15.02.55",
            "exp": "08.10.84",
            "face": 228120
          },
          "permit": {
            "name": "Ena Adler",
            "id": "I-2283",
            "purpose": "Kunjungan",
            "duration": "5",
            "exp": "07.11.84"
          },
          "workcard": {
            "name": "Hadi Adler",
            "id": "W-2117",
            "field": "Manufaktur",
            "employer": "HarborCo",
            "exp": "10.02.85",
            "face": 228120
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 302939
        },
        "docs": {
          "passport": {
            "name": "Yani Fenn",
            "id": "P-1755",
            "nation": "United Fed",
            "dob": "11.06.74",
            "exp": "08.04.85",
            "face": 302939
          },
          "workcard": {
            "name": "Yani Fenn",
            "id": "W-2531",
            "field": "Pertanian",
            "employer": "HarborCo",
            "exp": "07.07.84",
            "face": 302939
          }
        },
        "issue": {
          "type": "missing_permit",
          "doc": "permit",
          "field": "missing",
          "reason": "Izin masuk tidak ada."
        }
      }
    ]
  },
  {
    "today": "08.04.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work",
      "duration_limit"
    ],
    "timeLimit": 36,
    "pay": 10,
    "expenses": 42,
    "cases": [
      {
        "person": {
          "face": 657297
        },
        "docs": {
          "passport": {
            "name": "Uma Orlov",
            "id": "P-2423",
            "nation": "United Fed",
            "dob": "22.01.51",
            "exp": "10.11.84",
            "face": 657297
          },
          "permit": {
            "name": "Uma Orlov",
            "id": "I-2443",
            "purpose": "Studi",
            "duration": "9",
            "exp": "11.11.84"
          },
          "workcard": {
            "name": "Uma Orlov",
            "id": "W-1783",
            "field": "Pertanian",
            "employer": "UnionMek",
            "exp": "11.09.84",
            "face": 657297
          }
        }
      },
      {
        "person": {
          "face": 529468
        },
        "docs": {
          "passport": {
            "name": "Sari Hale",
            "id": "P-2229",
            "nation": "Republia",
            "dob": "09.04.64",
            "exp": "13.06.84",
            "face": 529468
          },
          "permit": {
            "name": "Sari Hale",
            "id": "I-1757",
            "purpose": "Studi",
            "duration": "10",
            "exp": "11.11.84"
          },
          "workcard": {
            "name": "Sari Hale",
            "id": "W-1887",
            "field": "Dapur",
            "employer": "HarborCo",
            "exp": "12.11.84",
            "face": 529468
          }
        }
      },
      {
        "person": {
          "face": 393681
        },
        "docs": {
          "permit": {
            "name": "Lina Tarn",
            "id": "I-1859",
            "purpose": "Kunjungan",
            "duration": "14",
            "exp": "11.04.85"
          },
          "workcard": {
            "name": "Lina Tarn",
            "id": "W-2264",
            "field": "Konstruksi",
            "employer": "CivicLab",
            "exp": "10.05.84",
            "face": 393681
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 16846
        },
        "docs": {
          "passport": {
            "name": "Putu Quinn",
            "id": "P-2002",
            "nation": "Republia",
            "dob": "10.08.58",
            "exp": "08.04.85",
            "face": 16846
          },
          "permit": {
            "name": "Putu Quinn",
            "id": "I-2231",
            "purpose": "Kunjungan",
            "duration": "11",
            "exp": "10.07.84"
          },
          "workcard": {
            "name": "Putu Quinn",
            "id": "W-2461",
            "field": "Manufaktur",
            "employer": "HarborCo",
            "exp": "08.11.84",
            "face": 16846
          }
        }
      },
      {
        "person": {
          "face": 901914
        },
        "docs": {
          "passport": {
            "name": "Nora Quinn",
            "id": "P-2165",
            "nation": "Arstotzka",
            "dob": "27.11.62",
            "exp": "11.05.84",
            "face": 901914
          },
          "permit": {
            "name": "Nora Quinn",
            "id": "I-1793",
            "purpose": "Keluarga",
            "duration": "11",
            "exp": "13.06.84"
          },
          "workcard": {
            "name": "Nora Quinn",
            "id": "W-2401",
            "field": "Pertanian",
            "employer": "UnionMek",
            "exp": "13.09.84",
            "face": 901914
          }
        }
      },
      {
        "person": {
          "face": 847164
        },
        "docs": {
          "passport": {
            "name": "Hadi Sato",
            "id": "P-2550",
            "nation": "Impor",
            "dob": "28.07.54",
            "exp": "12.07.84",
            "face": 847164
          },
          "permit": {
            "name": "Hadi Sato",
            "id": "I-2314",
            "purpose": "Studi",
            "duration": "6",
            "exp": "08.06.84"
          },
          "workcard": {
            "name": "Hadi Sato",
            "id": "W-1957",
            "field": "Logistik",
            "employer": "BrevCorp",
            "exp": "08.01.85",
            "face": 847164
          }
        },
        "issue": {
          "type": "bad_nation",
          "doc": "passport",
          "field": "nation",
          "reason": "Negara asal tidak diizinkan."
        }
      }
    ]
  },
  {
    "today": "09.04.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work",
      "duration_limit"
    ],
    "timeLimit": 35,
    "pay": 10,
    "expenses": 40,
    "cases": [
      {
        "person": {
          "face": 656655
        },
        "docs": {
          "passport": {
            "name": "Omar Pavel",
            "id": "P-2429",
            "nation": "Republia",
            "dob": "28.01.57",
            "exp": "13.04.85",
            "face": 656655
          },
          "permit": {
            "name": "Gita Erik",
            "id": "I-2134",
            "purpose": "Studi",
            "duration": "10",
            "exp": "12.08.84"
          },
          "workcard": {
            "name": "Omar Pavel",
            "id": "W-2126",
            "field": "Pertanian",
            "employer": "BrevCorp",
            "exp": "11.05.84",
            "face": 656655
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 281934
        },
        "docs": {
          "passport": {
            "name": "Ari Costa",
            "id": "P-2428",
            "nation": "Antegria",
            "dob": "14.04.54",
            "exp": "11.04.85",
            "face": 281934
          },
          "permit": {
            "name": "Ari Costa",
            "id": "I-2061",
            "purpose": "Keluarga",
            "duration": "10",
            "exp": "07.10.83"
          },
          "workcard": {
            "name": "Ari Costa",
            "id": "W-2503",
            "field": "Logistik",
            "employer": "HarborCo",
            "exp": "12.07.84",
            "face": 281934
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "permit",
          "field": "exp",
          "reason": "Izin Masuk kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 975425
        },
        "docs": {
          "passport": {
            "name": "Faro Lorn",
            "id": "P-2371",
            "nation": "Arstotzka",
            "dob": "21.06.71",
            "exp": "10.06.84",
            "face": 975425
          },
          "permit": {
            "name": "Faro Lorn",
            "id": "I-2223",
            "purpose": "Transit",
            "duration": "9",
            "exp": "10.06.84"
          },
          "workcard": {
            "name": "Faro Lorn",
            "id": "W-2389",
            "field": "Manufaktur",
            "employer": "NordWorks",
            "exp": "11.12.84",
            "face": 975425
          }
        }
      },
      {
        "person": {
          "face": 276080
        },
        "docs": {
          "passport": {
            "name": "Rani Hale",
            "id": "P-2502",
            "nation": "Arstotzka",
            "dob": "08.01.63",
            "exp": "09.10.84",
            "face": 276080
          },
          "permit": {
            "name": "Rani Hale",
            "id": "I-1822",
            "purpose": "Keluarga",
            "duration": "5",
            "exp": "13.11.84"
          },
          "workcard": {
            "name": "Rani Hale",
            "id": "W-1779",
            "field": "Dapur",
            "employer": "BrevCorp",
            "exp": "12.05.84",
            "face": 276080
          }
        }
      },
      {
        "person": {
          "face": 904658
        },
        "docs": {
          "passport": {
            "name": "Omar Garo",
            "id": "P-1986",
            "nation": "Republia",
            "dob": "07.01.40",
            "exp": "14.05.84",
            "face": 904658
          },
          "permit": {
            "name": "Omar Garo",
            "id": "I-1883",
            "purpose": "Kunjungan",
            "duration": "6",
            "exp": "11.05.84"
          },
          "workcard": {
            "name": "Omar Garo",
            "id": "W-1911",
            "field": "Logistik",
            "employer": "UnionMek",
            "exp": "10.03.85",
            "face": 904658
          }
        }
      },
      {
        "person": {
          "face": 994404
        },
        "docs": {
          "passport": {
            "name": "Hadi Jaro",
            "id": "P-2201",
            "nation": "Obristan",
            "dob": "19.11.55",
            "exp": "12.11.84",
            "face": 994404
          },
          "permit": {
            "name": "Hadi Jaro",
            "id": "I-2172",
            "purpose": "Kerja",
            "duration": "13",
            "exp": "14.02.85"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Tujuan kerja tetapi kartu kerja tidak ada."
        }
      }
    ]
  },
  {
    "today": "10.04.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work",
      "duration_limit"
    ],
    "timeLimit": 34,
    "pay": 10,
    "expenses": 41,
    "cases": [
      {
        "person": {
          "face": 414545
        },
        "docs": {
          "passport": {
            "name": "Ena Fenn",
            "id": "P-1849",
            "nation": "Antegria",
            "dob": "04.03.52",
            "exp": "15.01.85",
            "face": 414545
          },
          "permit": {
            "name": "Ena Fenn",
            "id": "I-1893",
            "purpose": "Kunjungan",
            "duration": "8",
            "exp": "12.12.84"
          },
          "workcard": {
            "name": "Ena Fenn",
            "id": "W-2168",
            "field": "Kebersihan",
            "employer": "NordWorks",
            "exp": "11.01.85",
            "face": 414545
          }
        }
      },
      {
        "person": {
          "face": 482449
        },
        "docs": {
          "passport": {
            "name": "Ena Voss",
            "id": "P-2298",
            "nation": "United Fed",
            "dob": "08.04.55",
            "exp": "15.06.84",
            "face": 482449
          },
          "permit": {
            "name": "Ena Voss",
            "id": "I-2226",
            "purpose": "Transit",
            "duration": "11",
            "exp": "14.12.84"
          },
          "workcard": {
            "name": "Ena Voss",
            "id": "W-2476",
            "field": "Logistik",
            "employer": "HarborCo",
            "exp": "10.08.84",
            "face": 599161
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 619506
        },
        "docs": {
          "passport": {
            "name": "Bela Tarn",
            "id": "P-1908",
            "nation": "Republia",
            "dob": "12.08.72",
            "exp": "10.11.84",
            "face": 619506
          },
          "permit": {
            "name": "Bela Tarn",
            "id": "I-2304",
            "purpose": "Kerja",
            "duration": "10",
            "exp": "11.03.85"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Tujuan kerja tetapi kartu kerja tidak ada."
        }
      },
      {
        "person": {
          "face": 282488
        },
        "docs": {
          "passport": {
            "name": "Hadi Dorin",
            "id": "P-2250",
            "nation": "Obristan",
            "dob": "06.11.70",
            "exp": "01.01.84",
            "face": 282488
          },
          "permit": {
            "name": "Hadi Dorin",
            "id": "I-2585",
            "purpose": "Kunjungan",
            "duration": "11",
            "exp": "10.03.85"
          },
          "workcard": {
            "name": "Hadi Dorin",
            "id": "W-1735",
            "field": "Pertanian",
            "employer": "UnionMek",
            "exp": "14.05.84",
            "face": 282488
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "passport",
          "field": "exp",
          "reason": "Paspor kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 493766
        },
        "docs": {
          "passport": {
            "name": "Kira Wren",
            "id": "P-2606",
            "nation": "Antegria",
            "dob": "19.04.56",
            "exp": "14.11.84",
            "face": 493766
          },
          "permit": {
            "name": "Kira Wren",
            "id": "I-2087",
            "purpose": "Kunjungan",
            "duration": "8",
            "exp": "11.04.85"
          },
          "workcard": {
            "name": "Kira Wren",
            "id": "W-2331",
            "field": "Kebersihan",
            "employer": "UnionMek",
            "exp": "15.02.85",
            "face": 493766
          }
        }
      },
      {
        "person": {
          "face": 597953
        },
        "docs": {
          "passport": {
            "name": "Ira Umar",
            "id": "P-1831",
            "nation": "Republia",
            "dob": "24.05.55",
            "exp": "01.02.84",
            "face": 597953
          },
          "permit": {
            "name": "Ira Umar",
            "id": "I-2392",
            "purpose": "Studi",
            "duration": "12",
            "exp": "15.06.84"
          },
          "workcard": {
            "name": "Ira Umar",
            "id": "W-2280",
            "field": "Pertanian",
            "employer": "BrevCorp",
            "exp": "13.08.84",
            "face": 597953
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "passport",
          "field": "exp",
          "reason": "Paspor kedaluwarsa."
        }
      }
    ]
  },
  {
    "today": "11.04.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work",
      "duration_limit"
    ],
    "timeLimit": 38,
    "pay": 10,
    "expenses": 42,
    "cases": [
      {
        "person": {
          "face": 525604
        },
        "docs": {
          "passport": {
            "name": "Joko Pavel",
            "id": "P-1826",
            "nation": "United Fed",
            "dob": "02.04.40",
            "exp": "15.09.84",
            "face": 525604
          },
          "permit": {
            "name": "Joko Pavel",
            "id": "I-2178",
            "purpose": "Studi",
            "duration": "4",
            "exp": "15.11.84"
          },
          "workcard": {
            "name": "Joko Pavel",
            "id": "W-1979",
            "field": "Dapur",
            "employer": "CivicLab",
            "exp": "11.03.85",
            "face": 525604
          }
        }
      },
      {
        "person": {
          "face": 249094
        },
        "docs": {
          "passport": {
            "name": "Rani Dorin",
            "id": "P-2187",
            "nation": "Republia",
            "dob": "23.10.69",
            "exp": "12.12.84",
            "face": 249094
          },
          "permit": {
            "name": "Rani Dorin",
            "id": "I-2175",
            "purpose": "Transit",
            "duration": "6",
            "exp": "15.10.84"
          },
          "workcard": {
            "name": "Rani Dorin",
            "id": "W-1943",
            "field": "Kebersihan",
            "employer": "BrevCorp",
            "exp": "16.08.84",
            "face": 249094
          }
        }
      },
      {
        "person": {
          "face": 985534
        },
        "docs": {
          "passport": {
            "name": "Ira Lorn",
            "id": "P-2020",
            "nation": "Antegria",
            "dob": "08.10.51",
            "exp": "15.08.84",
            "face": 985534
          },
          "permit": {
            "name": "Ira Lorn",
            "id": "I-2577",
            "purpose": "Kunjungan",
            "duration": "8",
            "exp": "16.02.85"
          },
          "workcard": {
            "name": "Ira Lorn",
            "id": "W-2332",
            "field": "Dapur",
            "employer": "BrevCorp",
            "exp": "15.03.85",
            "face": 985534
          }
        }
      },
      {
        "person": {
          "face": 962261
        },
        "docs": {
          "passport": {
            "name": "Rani Brun",
            "id": "P-2185",
            "nation": "Obristan",
            "dob": "07.07.49",
            "exp": "13.07.84",
            "face": 962261
          },
          "permit": {
            "name": "Rani Brun",
            "id": "I-1779",
            "purpose": "Kunjungan",
            "duration": "7",
            "exp": "14.03.85"
          },
          "workcard": {
            "name": "Rani Brun",
            "id": "W-1804",
            "field": "Kebersihan",
            "employer": "CivicLab",
            "exp": "15.08.84",
            "face": 747099
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 456212
        },
        "docs": {
          "passport": {
            "name": "Wati Fenn",
            "id": "P-2488",
            "nation": "Antegria",
            "dob": "05.04.45",
            "exp": "14.10.84",
            "face": 456212
          },
          "permit": {
            "name": "Wati Dorin",
            "id": "I-1895",
            "purpose": "Kunjungan",
            "duration": "3",
            "exp": "14.09.84"
          },
          "workcard": {
            "name": "Wati Fenn",
            "id": "W-1937",
            "field": "Dapur",
            "employer": "BrevCorp",
            "exp": "14.07.84",
            "face": 456212
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 189444
        },
        "docs": {
          "passport": {
            "name": "Uma Brun",
            "id": "P-1810",
            "nation": "Antegria",
            "dob": "20.03.62",
            "exp": "11.04.85",
            "face": 189444
          },
          "permit": {
            "name": "Uma Brun",
            "id": "I-2009",
            "purpose": "Transit",
            "duration": "6",
            "exp": "14.12.84"
          },
          "workcard": {
            "name": "Uma Brun",
            "id": "W-1939",
            "field": "Kebersihan",
            "employer": "BrevCorp",
            "exp": "02.11.83",
            "face": 189444
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "workcard",
          "field": "exp",
          "reason": "Kartu Kerja kedaluwarsa."
        }
      }
    ]
  },
  {
    "today": "12.04.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work",
      "duration_limit"
    ],
    "timeLimit": 37,
    "pay": 10,
    "expenses": 40,
    "cases": [
      {
        "person": {
          "face": 30379
        },
        "docs": {
          "passport": {
            "name": "Tono Kern",
            "id": "P-2243",
            "nation": "Antegria",
            "dob": "13.10.70",
            "exp": "15.10.84",
            "face": 30379
          },
          "permit": {
            "name": "Tono Kern",
            "id": "I-2456",
            "purpose": "Transit",
            "duration": "5",
            "exp": "13.02.85"
          },
          "workcard": {
            "name": "Tono Kern",
            "id": "W-2164",
            "field": "Kebersihan",
            "employer": "BrevCorp",
            "exp": "12.03.85",
            "face": 30379
          }
        }
      },
      {
        "person": {
          "face": 558287
        },
        "docs": {
          "passport": {
            "name": "Miko Jaro",
            "id": "P-2212",
            "nation": "United Fed",
            "dob": "14.01.73",
            "exp": "13.12.84",
            "face": 558287
          },
          "permit": {
            "name": "Miko Jaro",
            "id": "I-2124",
            "purpose": "Transit",
            "duration": "6",
            "exp": "15.01.85"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Kartu kerja tidak ada."
        }
      },
      {
        "person": {
          "face": 88740
        },
        "docs": {
          "passport": {
            "name": "Faro Dorin",
            "id": "P-2343",
            "nation": "Arstotzka",
            "dob": "17.01.72",
            "exp": "16.12.84",
            "face": 88740
          },
          "permit": {
            "name": "Faro Dorin",
            "id": "I-2266",
            "purpose": "Keluarga",
            "duration": "10",
            "exp": "16.03.85"
          },
          "workcard": {
            "name": "Faro Dorin",
            "id": "W-2549",
            "field": "Dapur",
            "employer": "CivicLab",
            "exp": "16.11.84",
            "face": 88740
          }
        }
      },
      {
        "person": {
          "face": 758306
        },
        "docs": {
          "passport": {
            "name": "Vera Dorin",
            "id": "P-2195",
            "nation": "Antegria",
            "dob": "25.02.68",
            "exp": "13.01.85",
            "face": 758306
          },
          "permit": {
            "name": "Vera Dorin",
            "id": "I-1924",
            "purpose": "Kunjungan",
            "duration": "14",
            "exp": "15.12.84"
          },
          "workcard": {
            "name": "Vera Dorin",
            "id": "W-2175",
            "field": "Kebersihan",
            "employer": "HarborCo",
            "exp": "17.05.84",
            "face": 881005
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 71498
        },
        "docs": {
          "passport": {
            "name": "Vera Wren",
            "id": "P-1953",
            "nation": "Arstotzka",
            "dob": "07.08.66",
            "exp": "16.02.85",
            "face": 71498
          },
          "permit": {
            "name": "Vera Wren",
            "id": "I-2005",
            "purpose": "Studi",
            "duration": "6",
            "exp": "12.08.84"
          },
          "workcard": {
            "name": "Vera Wren",
            "id": "W-2125",
            "field": "Logistik",
            "employer": "HarborCo",
            "exp": "14.06.84",
            "face": 376633
          }
        },
        "issue": {
          "type": "bad_face",
          "doc": "workcard",
          "field": "face",
          "reason": "Foto di Kartu Kerja tidak cocok dengan pemohon."
        }
      },
      {
        "person": {
          "face": 794488
        },
        "docs": {
          "passport": {
            "name": "Sari Jaro",
            "id": "P-2070",
            "nation": "Antegria",
            "dob": "17.09.72",
            "exp": "17.03.85",
            "face": 794488
          },
          "permit": {
            "name": "Sari Jaro",
            "id": "I-1766",
            "purpose": "Keluarga",
            "duration": "7",
            "exp": "15.09.84"
          },
          "workcard": {
            "name": "Sari Jaro",
            "id": "W-2102",
            "field": "Logistik",
            "employer": "BrevCorp",
            "exp": "16.07.84",
            "face": 794488
          }
        }
      }
    ]
  },
  {
    "today": "13.04.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work",
      "duration_limit"
    ],
    "timeLimit": 36,
    "pay": 10,
    "expenses": 41,
    "cases": [
      {
        "person": {
          "face": 863051
        },
        "docs": {
          "passport": {
            "name": "Sari Nadi",
            "id": "P-2315",
            "nation": "Antegria",
            "dob": "13.05.71",
            "exp": "18.12.84",
            "face": 863051
          },
          "permit": {
            "name": "Sari Nadi",
            "id": "I-2186",
            "purpose": "Transit",
            "duration": "7",
            "exp": "16.11.84"
          },
          "workcard": {
            "name": "Sari Nadi",
            "id": "W-2053",
            "field": "Konstruksi",
            "employer": "NordWorks",
            "exp": "03.03.84",
            "face": 863051
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "workcard",
          "field": "exp",
          "reason": "Kartu Kerja kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 518974
        },
        "docs": {
          "passport": {
            "name": "Dima Wren",
            "id": "P-2532",
            "nation": "Antegria",
            "dob": "04.02.74",
            "exp": "03.03.84",
            "face": 518974
          },
          "permit": {
            "name": "Dima Wren",
            "id": "I-2541",
            "purpose": "Kunjungan",
            "duration": "9",
            "exp": "16.03.85"
          },
          "workcard": {
            "name": "Dima Wren",
            "id": "W-2052",
            "field": "Pertanian",
            "employer": "CivicLab",
            "exp": "17.11.84",
            "face": 518974
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "passport",
          "field": "exp",
          "reason": "Paspor kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 487348
        },
        "docs": {
          "passport": {
            "name": "Vera Marek",
            "id": "P-2553",
            "nation": "United Fed",
            "dob": "13.09.57",
            "exp": "18.12.84",
            "face": 487348
          },
          "permit": {
            "name": "Vera Marek",
            "id": "I-2096",
            "purpose": "Keluarga",
            "duration": "6",
            "exp": "16.07.84"
          },
          "workcard": {
            "name": "Vera Marek",
            "id": "W-2509",
            "field": "Logistik",
            "employer": "BrevCorp",
            "exp": "13.05.84",
            "face": 487348
          }
        }
      },
      {
        "person": {
          "face": 157015
        },
        "docs": {
          "passport": {
            "name": "Omar Costa",
            "id": "P-2438",
            "nation": "Arstotzka",
            "dob": "04.10.45",
            "exp": "18.07.84",
            "face": 157015
          },
          "permit": {
            "name": "Omar Costa",
            "id": "I-2329",
            "purpose": "Studi",
            "duration": "11",
            "exp": "14.03.85"
          },
          "workcard": {
            "name": "Omar Costa",
            "id": "W-2434",
            "field": "Pertanian",
            "employer": "NordWorks",
            "exp": "13.03.85",
            "face": 157015
          }
        }
      },
      {
        "person": {
          "face": 266113
        },
        "docs": {
          "passport": {
            "name": "Yani Brun",
            "id": "P-1857",
            "nation": "Antegria",
            "dob": "02.03.46",
            "exp": "18.12.84",
            "face": 266113
          },
          "permit": {
            "name": "Yani Brun",
            "id": "I-1768",
            "purpose": "Transit",
            "duration": "2",
            "exp": "08.11.83"
          },
          "workcard": {
            "name": "Yani Brun",
            "id": "W-2071",
            "field": "Pertanian",
            "employer": "CivicLab",
            "exp": "15.04.85",
            "face": 266113
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "permit",
          "field": "exp",
          "reason": "Izin Masuk kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 39848
        },
        "docs": {
          "passport": {
            "name": "Zaki Nadi",
            "id": "P-2234",
            "nation": "Arstotzka",
            "dob": "10.07.58",
            "exp": "16.07.84",
            "face": 39848
          },
          "permit": {
            "name": "Zaki Nadi",
            "id": "I-2465",
            "purpose": "Transit",
            "duration": "12",
            "exp": "16.06.84"
          },
          "workcard": {
            "name": "Zaki Nadi",
            "id": "W-1957",
            "field": "Kebersihan",
            "employer": "NordWorks",
            "exp": "14.03.85",
            "face": 39848
          }
        }
      }
    ]
  },
  {
    "today": "14.04.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work",
      "duration_limit"
    ],
    "timeLimit": 35,
    "pay": 10,
    "expenses": 42,
    "cases": [
      {
        "person": {
          "face": 829498
        },
        "docs": {
          "passport": {
            "name": "Hadi Yuri",
            "id": "P-2432",
            "nation": "Antegria",
            "dob": "23.06.40",
            "exp": "18.10.84",
            "face": 829498
          },
          "permit": {
            "name": "Tono Wren",
            "id": "I-2511",
            "purpose": "Keluarga",
            "duration": "11",
            "exp": "14.01.85"
          },
          "workcard": {
            "name": "Hadi Yuri",
            "id": "W-2220",
            "field": "Pertanian",
            "employer": "CivicLab",
            "exp": "18.08.84",
            "face": 829498
          }
        },
        "issue": {
          "type": "bad_name",
          "doc": "permit",
          "field": "name",
          "reason": "Nama di Izin Masuk tidak cocok."
        }
      },
      {
        "person": {
          "face": 809722
        },
        "docs": {
          "passport": {
            "name": "Wati Adler",
            "id": "P-1742",
            "nation": "Arstotzka",
            "dob": "03.08.65",
            "exp": "16.10.84",
            "face": 809722
          },
          "permit": {
            "name": "Wati Adler",
            "id": "I-1787",
            "purpose": "Transit",
            "duration": "7",
            "exp": "18.08.84"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Kartu kerja tidak ada."
        }
      },
      {
        "person": {
          "face": 683091
        },
        "docs": {
          "passport": {
            "name": "Joko Radu",
            "id": "P-2476",
            "nation": "Obristan",
            "dob": "25.12.60",
            "exp": "17.08.84",
            "face": 683091
          },
          "permit": {
            "name": "Joko Radu",
            "id": "I-1859",
            "purpose": "Transit",
            "duration": "15",
            "exp": "16.12.84"
          },
          "workcard": {
            "name": "Joko Radu",
            "id": "W-1848",
            "field": "Pertanian",
            "employer": "NordWorks",
            "exp": "17.01.85",
            "face": 683091
          }
        },
        "issue": {
          "type": "bad_duration",
          "doc": "permit",
          "field": "duration",
          "reason": "Durasi izin masuk melebihi 14 hari."
        }
      },
      {
        "person": {
          "face": 904762
        },
        "docs": {
          "passport": {
            "name": "Sari Marek",
            "id": "P-2607",
            "nation": "Obristan",
            "dob": "25.10.75",
            "exp": "16.06.84",
            "face": 904762
          },
          "permit": {
            "name": "Sari Marek",
            "id": "I-2137",
            "purpose": "Transit",
            "duration": "7",
            "exp": "15.06.84"
          },
          "workcard": {
            "name": "Sari Marek",
            "id": "W-2046",
            "field": "Pertanian",
            "employer": "HarborCo",
            "exp": "19.12.84",
            "face": 904762
          }
        }
      },
      {
        "person": {
          "face": 554718
        },
        "docs": {
          "passport": {
            "name": "Nora Voss",
            "id": "P-2544",
            "nation": "Republia",
            "dob": "03.11.69",
            "exp": "15.06.84",
            "face": 554718
          },
          "permit": {
            "name": "Nora Voss",
            "id": "I-1842",
            "purpose": "Keluarga",
            "duration": "8",
            "exp": "09.12.83"
          },
          "workcard": {
            "name": "Nora Voss",
            "id": "W-2268",
            "field": "Manufaktur",
            "employer": "UnionMek",
            "exp": "16.05.84",
            "face": 554718
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "permit",
          "field": "exp",
          "reason": "Izin Masuk kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 606721
        },
        "docs": {
          "passport": {
            "name": "Rani Fenn",
            "id": "P-2310",
            "nation": "United Fed",
            "dob": "08.10.55",
            "exp": "16.03.85",
            "face": 606721
          },
          "permit": {
            "name": "Rani Fenn",
            "id": "I-2021",
            "purpose": "Kerja",
            "duration": "11",
            "exp": "19.07.84"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Tujuan kerja tetapi kartu kerja tidak ada."
        }
      }
    ]
  },
  {
    "today": "15.04.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work",
      "duration_limit"
    ],
    "timeLimit": 34,
    "pay": 10,
    "expenses": 40,
    "cases": [
      {
        "person": {
          "face": 933931
        },
        "docs": {
          "passport": {
            "name": "Dima Adler",
            "id": "P-2310",
            "nation": "Impor",
            "dob": "08.05.43",
            "exp": "16.04.85",
            "face": 933931
          },
          "permit": {
            "name": "Dima Adler",
            "id": "I-2412",
            "purpose": "Kunjungan",
            "duration": "6",
            "exp": "19.11.84"
          },
          "workcard": {
            "name": "Dima Adler",
            "id": "W-1888",
            "field": "Logistik",
            "employer": "CivicLab",
            "exp": "16.11.84",
            "face": 933931
          }
        },
        "issue": {
          "type": "bad_nation",
          "doc": "passport",
          "field": "nation",
          "reason": "Negara asal tidak diizinkan."
        }
      },
      {
        "person": {
          "face": 19184
        },
        "docs": {
          "passport": {
            "name": "Tono Lorn",
            "id": "P-2372",
            "nation": "Kolechia",
            "dob": "09.04.63",
            "exp": "20.02.85",
            "face": 19184
          },
          "permit": {
            "name": "Tono Lorn",
            "id": "I-1808",
            "purpose": "Studi",
            "duration": "13",
            "exp": "18.12.84"
          },
          "workcard": {
            "name": "Tono Lorn",
            "id": "W-2494",
            "field": "Logistik",
            "employer": "HarborCo",
            "exp": "17.07.84",
            "face": 19184
          }
        },
        "issue": {
          "type": "bad_nation",
          "doc": "passport",
          "field": "nation",
          "reason": "Negara asal tidak diizinkan."
        }
      },
      {
        "person": {
          "face": 429225
        },
        "docs": {
          "passport": {
            "name": "Zaki Marek",
            "id": "P-1969",
            "nation": "United Fed",
            "dob": "02.12.73",
            "exp": "19.04.85",
            "face": 429225
          },
          "permit": {
            "name": "Zaki Marek",
            "id": "I-2179",
            "purpose": "Studi",
            "duration": "30",
            "exp": "20.12.84"
          },
          "workcard": {
            "name": "Zaki Marek",
            "id": "W-2466",
            "field": "Manufaktur",
            "employer": "CivicLab",
            "exp": "16.05.84",
            "face": 429225
          }
        },
        "issue": {
          "type": "bad_duration",
          "doc": "permit",
          "field": "duration",
          "reason": "Durasi izin masuk melebihi 14 hari."
        }
      },
      {
        "person": {
          "face": 379041
        },
        "docs": {
          "passport": {
            "name": "Faro Voss",
            "id": "P-2525",
            "nation": "Impor",
            "dob": "17.09.73",
            "exp": "17.07.84",
            "face": 379041
          },
          "permit": {
            "name": "Faro Voss",
            "id": "I-2043",
            "purpose": "Kunjungan",
            "duration": "12",
            "exp": "17.06.84"
          },
          "workcard": {
            "name": "Faro Voss",
            "id": "W-2239",
            "field": "Manufaktur",
            "employer": "UnionMek",
            "exp": "15.10.84",
            "face": 379041
          }
        },
        "issue": {
          "type": "bad_nation",
          "doc": "passport",
          "field": "nation",
          "reason": "Negara asal tidak diizinkan."
        }
      },
      {
        "person": {
          "face": 844924
        },
        "docs": {
          "passport": {
            "name": "Gita Voss",
            "id": "P-2416",
            "nation": "Arstotzka",
            "dob": "04.10.65",
            "exp": "18.10.84",
            "face": 844924
          },
          "permit": {
            "name": "Gita Voss",
            "id": "I-1813",
            "purpose": "Transit",
            "duration": "4",
            "exp": "19.10.84"
          },
          "workcard": {
            "name": "Gita Voss",
            "id": "W-1924",
            "field": "Logistik",
            "employer": "HarborCo",
            "exp": "15.08.84",
            "face": 844924
          }
        }
      },
      {
        "person": {
          "face": 409807
        },
        "docs": {
          "passport": {
            "name": "Ari Adler",
            "id": "P-2077",
            "nation": "Obristan",
            "dob": "01.06.42",
            "exp": "16.06.84",
            "face": 409807
          },
          "permit": {
            "name": "Ari Adler",
            "id": "I-2274",
            "purpose": "Keluarga",
            "duration": "5",
            "exp": "06.12.83"
          },
          "workcard": {
            "name": "Ari Adler",
            "id": "W-2589",
            "field": "Pertanian",
            "employer": "BrevCorp",
            "exp": "16.10.84",
            "face": 409807
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "permit",
          "field": "exp",
          "reason": "Izin Masuk kedaluwarsa."
        }
      }
    ]
  },
  {
    "today": "16.04.84",
    "ruleIds": [
      "have_passport",
      "have_permit",
      "have_workcard",
      "name_match",
      "not_expired",
      "face_match",
      "nation_allowed",
      "purpose_work",
      "duration_limit"
    ],
    "timeLimit": 38,
    "pay": 10,
    "expenses": 41,
    "cases": [
      {
        "person": {
          "face": 814535
        },
        "docs": {
          "passport": {
            "name": "Putu Sato",
            "id": "P-2177",
            "nation": "Republia",
            "dob": "12.07.67",
            "exp": "12.01.84",
            "face": 814535
          },
          "permit": {
            "name": "Putu Sato",
            "id": "I-2237",
            "purpose": "Studi",
            "duration": "8",
            "exp": "19.01.85"
          },
          "workcard": {
            "name": "Putu Sato",
            "id": "W-1830",
            "field": "Manufaktur",
            "employer": "UnionMek",
            "exp": "19.05.84",
            "face": 814535
          }
        },
        "issue": {
          "type": "bad_expired",
          "doc": "passport",
          "field": "exp",
          "reason": "Paspor kedaluwarsa."
        }
      },
      {
        "person": {
          "face": 516066
        },
        "docs": {
          "permit": {
            "name": "Omar Radu",
            "id": "I-1843",
            "purpose": "Kunjungan",
            "duration": "7",
            "exp": "19.08.84"
          },
          "workcard": {
            "name": "Omar Radu",
            "id": "W-2199",
            "field": "Konstruksi",
            "employer": "NordWorks",
            "exp": "20.08.84",
            "face": 516066
          }
        },
        "issue": {
          "type": "missing_passport",
          "doc": "passport",
          "field": "missing",
          "reason": "Paspor tidak ada."
        }
      },
      {
        "person": {
          "face": 701333
        },
        "docs": {
          "passport": {
            "name": "Dima Marek",
            "id": "P-2614",
            "nation": "United Fed",
            "dob": "15.05.54",
            "exp": "17.02.85",
            "face": 701333
          },
          "permit": {
            "name": "Dima Marek",
            "id": "I-2289",
            "purpose": "Transit",
            "duration": "7",
            "exp": "18.09.84"
          },
          "workcard": {
            "name": "Dima Marek",
            "id": "W-2556",
            "field": "Kebersihan",
            "employer": "HarborCo",
            "exp": "18.07.84",
            "face": 701333
          }
        }
      },
      {
        "person": {
          "face": 198136
        },
        "docs": {
          "passport": {
            "name": "Rani Nadi",
            "id": "P-1829",
            "nation": "Arstotzka",
            "dob": "17.10.44",
            "exp": "20.08.84",
            "face": 198136
          },
          "permit": {
            "name": "Rani Nadi",
            "id": "I-1913",
            "purpose": "Kerja",
            "duration": "11",
            "exp": "20.01.85"
          }
        },
        "issue": {
          "type": "missing_workcard",
          "doc": "workcard",
          "field": "missing",
          "reason": "Tujuan kerja tetapi kartu kerja tidak ada."
        }
      },
      {
        "person": {
          "face": 936495
        },
        "docs": {
          "passport": {
            "name": "Gita Marek",
            "id": "P-2422",
            "nation": "Republia",
            "dob": "03.04.44",
            "exp": "16.03.85",
            "face": 936495
          },
          "permit": {
            "name": "Gita Marek",
            "id": "I-2610",
            "purpose": "Keluarga",
            "duration": "15",
            "exp": "19.09.84"
          },
          "workcard": {
            "name": "Gita Marek",
            "id": "W-2226",
            "field": "Logistik",
            "employer": "UnionMek",
            "exp": "18.04.85",
            "face": 936495
          }
        },
        "issue": {
          "type": "bad_duration",
          "doc": "permit",
          "field": "duration",
          "reason": "Durasi izin masuk melebihi 14 hari."
        }
      },
      {
        "person": {
          "face": 706256
        },
        "docs": {
          "passport": {
            "name": "Uma Ivan",
            "id": "P-2289",
            "nation": "Republia",
            "dob": "02.12.41",
            "exp": "19.03.85",
            "face": 706256
          },
          "permit": {
            "name": "Uma Ivan",
            "id": "I-2518",
            "purpose": "Studi",
            "duration": "14",
            "exp": "17.02.85"
          },
          "workcard": {
            "name": "Uma Ivan",
            "id": "W-1928",
            "field": "Dapur",
            "employer": "BrevCorp",
            "exp": "16.08.84",
            "face": 706256
          }
        }
      }
    ]
  }
];
