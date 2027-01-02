/**
 * 香港 18 區代表座標、直線距離與車程估算、輪候狀態分類工具（支援繁體中文及英文）
 */

window.HKRadarGeo = (function () {
  "use strict";

  const DISTRICTS = [
    // Hong Kong Island
    {
      id: "central_western",
      name: "中西區（中環/上環）",
      nameEn: "Central & Western (Central / Sheung Wan)",
      shortName: "中西區",
      shortNameEn: "Central / Western",
      region: "hk",
      lat: 22.2819,
      lng: 114.1583,
    },
    {
      id: "wan_chai",
      name: "灣仔區（灣仔/銅鑼灣）",
      nameEn: "Wan Chai (Wan Chai / Causeway Bay)",
      shortName: "灣仔區",
      shortNameEn: "Wan Chai / CWB",
      region: "hk",
      lat: 22.2775,
      lng: 114.1731,
    },
    {
      id: "eastern",
      name: "東區（太古/柴灣）",
      nameEn: "Eastern (Tai Koo / Chai Wan)",
      shortName: "東區",
      shortNameEn: "Eastern",
      region: "hk",
      lat: 22.2849,
      lng: 114.2165,
    },
    {
      id: "southern",
      name: "南區（香港仔/黃竹坑）",
      nameEn: "Southern (Aberdeen / Wong Chuk Hang)",
      shortName: "南區",
      shortNameEn: "Southern",
      region: "hk",
      lat: 22.2481,
      lng: 114.1553,
    },

    // Kowloon
    {
      id: "yau_tsim_mong",
      name: "油尖旺區（旺角/尖沙咀）",
      nameEn: "Yau Tsim Mong (Mong Kok / TST)",
      shortName: "油尖旺",
      shortNameEn: "Mong Kok / TST",
      region: "kln",
      lat: 22.3130,
      lng: 114.1704,
    },
    {
      id: "sham_shui_po",
      name: "深水埗區",
      nameEn: "Sham Shui Po (Cheung Sha Wan / Mei Foo)",
      shortName: "深水埗",
      shortNameEn: "Sham Shui Po",
      region: "kln",
      lat: 22.3307,
      lng: 114.1622,
    },
    {
      id: "kowloon_city",
      name: "九龍城區",
      nameEn: "Kowloon City (Kowloon Tong / Ho Man Tin)",
      shortName: "九龍城",
      shortNameEn: "Kowloon City",
      region: "kln",
      lat: 22.3264,
      lng: 114.1870,
    },
    {
      id: "wong_tai_sin",
      name: "黃大仙區",
      nameEn: "Wong Tai Sin (Diamond Hill / Tsz Wan Shan)",
      shortName: "黃大仙",
      shortNameEn: "Wong Tai Sin",
      region: "kln",
      lat: 22.3418,
      lng: 114.1939,
    },
    {
      id: "kwun_tong",
      name: "觀塘區",
      nameEn: "Kwun Tong (Kowloon Bay / Lam Tin)",
      shortName: "觀塘",
      shortNameEn: "Kwun Tong",
      region: "kln",
      lat: 22.3121,
      lng: 114.2261,
    },

    // New Territories & Islands
    {
      id: "tsuen_wan",
      name: "荃灣區",
      nameEn: "Tsuen Wan (Sham Tseng)",
      shortName: "荃灣",
      shortNameEn: "Tsuen Wan",
      region: "nt",
      lat: 22.3714,
      lng: 114.1139,
    },
    {
      id: "kwai_tsing",
      name: "葵青區",
      nameEn: "Kwai Tsing (Kwai Fong / Tsing Yi)",
      shortName: "葵青",
      shortNameEn: "Kwai Tsing",
      region: "nt",
      lat: 22.3569,
      lng: 114.1277,
    },
    {
      id: "sha_tin",
      name: "沙田區",
      nameEn: "Sha Tin (Tai Wai / Ma On Shan)",
      shortName: "沙田",
      shortNameEn: "Sha Tin",
      region: "nt",
      lat: 22.3820,
      lng: 114.1883,
    },
    {
      id: "tai_po",
      name: "大埔區",
      nameEn: "Tai Po (Tai Wo)",
      shortName: "大埔",
      shortNameEn: "Tai Po",
      region: "nt",
      lat: 22.4447,
      lng: 114.1688,
    },
    {
      id: "north",
      name: "北區（上水/粉嶺）",
      nameEn: "North (Sheung Shui / Fanling)",
      shortName: "北區",
      shortNameEn: "North",
      region: "nt",
      lat: 22.4979,
      lng: 114.1380,
    },
    {
      id: "tuen_mun",
      name: "屯門區",
      nameEn: "Tuen Mun (Siu Hong)",
      shortName: "屯門",
      shortNameEn: "Tuen Mun",
      region: "nt",
      lat: 22.3916,
      lng: 113.9772,
    },
    {
      id: "yuen_long",
      name: "元朗區",
      nameEn: "Yuen Long (Town Centre / Kam Tin)",
      shortName: "元朗",
      shortNameEn: "Yuen Long",
      region: "nt",
      lat: 22.4446,
      lng: 114.0273,
    },
    {
      id: "tin_shui_wai",
      name: "天水圍",
      nameEn: "Tin Shui Wai (Yuen Long West)",
      shortName: "天水圍",
      shortNameEn: "Tin Shui Wai",
      region: "nt",
      lat: 22.4586,
      lng: 114.0020,
    },
    {
      id: "sai_kung_tko",
      name: "西貢區（將軍澳）",
      nameEn: "Sai Kung (Tseung Kwan O / Hang Hau)",
      shortName: "將軍澳/西貢",
      shortNameEn: "Tseung Kwan O",
      region: "nt",
      lat: 22.3129,
      lng: 114.2602,
    },
    {
      id: "tung_chung",
      name: "離島區（東涌/機場）",
      nameEn: "Islands (Tung Chung / Airport)",
      shortName: "東涌",
      shortNameEn: "Tung Chung",
      region: "nt",
      lat: 22.2892,
      lng: 113.9412,
    },
    {
      id: "cheung_chau",
      name: "離島區（長洲）",
      nameEn: "Islands (Cheung Chau)",
      shortName: "長洲",
      shortNameEn: "Cheung Chau",
      region: "nt",
      lat: 22.2089,
      lng: 114.0282,
      isCheungChau: true,
    },
  ];

  const DISTRICT_BY_ID = Object.fromEntries(DISTRICTS.map((d) => [d.id, d]));

  function toRad(deg) {
    return (deg * Math.PI) / 180;
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function isOnCheungChau(lat, lng) {
    return haversineKm(lat, lng, 22.2089, 114.0282) < 3.2;
  }

  function isOnHkIsland(userLoc) {
    if (userLoc.region === "hk") return true;
    if (userLoc.region === "kln" || userLoc.region === "nt") return false;
    return userLoc.lat < 22.296 && userLoc.lng > 114.11 && userLoc.lng < 114.268;
  }

  function isOnLantau(lat, lng) {
    return lng < 114.025 && lat < 22.33;
  }

  function estimateTravel(userLoc, hospital) {
    if (!userLoc || hospital.lat == null || hospital.lng == null) {
      return null;
    }

    const distanceKm = haversineKm(userLoc.lat, userLoc.lng, hospital.lat, hospital.lng);
    const userOnCC = Boolean(userLoc.isCheungChau) || isOnCheungChau(userLoc.lat, userLoc.lng);

    if (hospital.requiresFerry) {
      if (userOnCC) {
        const localMinutes = Math.max(4, Math.round(distanceKm * 12 + 3));
        return {
          distanceKm,
          travelMinutes: localMinutes,
          ferryRequired: false,
          crossHarbour: false,
          note: "長洲島內前往",
          noteEn: "Within Cheung Chau",
        };
      }
      const toCentralKm = haversineKm(userLoc.lat, userLoc.lng, 22.2869, 114.1578);
      const toPierMinutes = Math.round(toCentralKm * 2.6 + 8);
      return {
        distanceKm,
        travelMinutes: toPierMinutes + 60,
        ferryRequired: true,
        crossHarbour: false,
        note: "須經中環乘搭渡輪前往",
        noteEn: "Ferry required via Central Pier 5",
      };
    }

    const roadKm = distanceKm * 1.32 + 0.6;
    const avgSpeedKmh = Math.min(46, 24 + distanceKm * 1.05);
    let minutes = (roadKm / avgSpeedKmh) * 60 + 4;

    const userHk = isOnHkIsland(userLoc);
    const hospHk = hospital.region === "hk";
    const crossHarbour = userHk !== hospHk;
    if (crossHarbour) {
      minutes += 12;
    }

    const userLantau = isOnLantau(userLoc.lat, userLoc.lng);
    const hospLantau = hospital.code === "NLT";
    if (userLantau !== hospLantau) {
      minutes += 5;
    }

    if (userOnCC) {
      minutes += 55;
    }

    const travelMinutes = Math.max(5, Math.round(minutes));
    return {
      distanceKm,
      travelMinutes,
      ferryRequired: userOnCC,
      crossHarbour,
      note: crossHarbour ? "含過海隧道緩衝" : "",
      noteEn: crossHarbour ? "Includes cross-harbour tunnel buffer" : "",
    };
  }

  function getWaitStatus(minutes, lang = "zh") {
    const isEn = lang === "en";
    if (minutes == null || Number.isNaN(minutes)) {
      return {
        key: "unknown",
        label: isEn ? "No Data" : "暫無資料",
        shortLabel: isEn ? "N/A" : "未知",
      };
    }
    if (minutes <= 60) {
      return {
        key: "green",
        label: isEn ? "Smooth · Fast" : "順暢 · 較快",
        shortLabel: isEn ? "Fast" : "較快",
      };
    }
    if (minutes <= 120) {
      return {
        key: "yellow",
        label: isEn ? "Moderate" : "一般 · 中等",
        shortLabel: isEn ? "Moderate" : "中等",
      };
    }
    if (minutes <= 180) {
      return {
        key: "orange",
        label: isEn ? "Busy · Long" : "繁忙 · 較長",
        shortLabel: isEn ? "Busy" : "較長",
      };
    }
    return {
      key: "red",
      label: isEn ? "Crowded · Very Long" : "爆滿 · 甚長",
      shortLabel: isEn ? "Crowded" : "爆滿",
    };
  }

  function formatDuration(totalMinutes, lang = "zh") {
    if (totalMinutes == null || Number.isNaN(totalMinutes)) return "--";
    const rounded = Math.max(0, Math.round(totalMinutes));
    const hours = Math.floor(rounded / 60);
    const mins = rounded % 60;

    if (lang === "en") {
      if (rounded < 60) return `${rounded} min`;
      const hrUnit = hours === 1 ? "hr" : "hrs";
      if (mins === 0) return `${hours} ${hrUnit}`;
      return `${hours} ${hrUnit} ${mins} min`;
    }

    if (rounded < 60) return `${rounded} 分鐘`;
    if (mins === 0) return `${hours} 小時`;
    return `${hours} 小時 ${mins} 分鐘`;
  }

  const HOSPITALS_META = [
    {
      code: "PYN",
      nameTc: "東區尤德夫人那打素醫院",
      nameEn: "Pamela Youde Nethersole Eastern Hospital",
      region: "hk",
      regionTc: "港島",
      regionEn: "Hong Kong Island",
      districtTc: "東區（柴灣）",
      districtEn: "Eastern (Chai Wan)",
      clusterTc: "港島東醫院聯網",
      clusterEn: "Hong Kong East Cluster",
      addressTc: "香港柴灣樂民道3號",
      addressEn: "3 Lok Man Road, Chai Wan, HK",
      tel: "2595 6111",
      lat: 22.26918,
      lng: 114.23643,
      requiresFerry: false,
      tags: ["柴灣", "杏花邨", "筲箕灣", "小西灣", "太古", "東區", "PYNEH"],
    },
    {
      code: "QMH",
      nameTc: "瑪麗醫院",
      nameEn: "Queen Mary Hospital",
      region: "hk",
      regionTc: "港島",
      regionEn: "Hong Kong Island",
      districtTc: "南區（薄扶林）",
      districtEn: "Southern (Pokfulam)",
      clusterTc: "港島西醫院聯網",
      clusterEn: "Hong Kong West Cluster",
      addressTc: "香港薄扶林道102號",
      addressEn: "102 Pokfulam Road, HK",
      tel: "2255 3838",
      lat: 22.2704,
      lng: 114.13117,
      requiresFerry: false,
      tags: ["薄扶林", "香港仔", "堅尼地城", "中環", "中西區", "南區", "QMH"],
    },
    {
      code: "RH",
      nameTc: "律敦治醫院",
      nameEn: "Ruttonjee Hospital",
      region: "hk",
      regionTc: "港島",
      regionEn: "Hong Kong Island",
      districtTc: "灣仔區",
      districtEn: "Wan Chai",
      clusterTc: "港島東醫院聯網",
      clusterEn: "Hong Kong East Cluster",
      addressTc: "香港灣仔皇后大道東266號",
      addressEn: "266 Queen's Road East, Wan Chai, HK",
      tel: "2291 2000",
      lat: 22.275909,
      lng: 114.17529,
      requiresFerry: false,
      tags: ["灣仔", "銅鑼灣", "跑馬地", "金鐘", "中環", "RH"],
    },
    {
      code: "CMC",
      nameTc: "明愛醫院",
      nameEn: "Caritas Medical Centre",
      region: "kln",
      regionTc: "九龍",
      regionEn: "Kowloon",
      districtTc: "深水埗區",
      districtEn: "Sham Shui Po",
      clusterTc: "九龍西醫院聯網",
      clusterEn: "Kowloon West Cluster",
      addressTc: "九龍深水埗永康街111號",
      addressEn: "111 Wing Hong Street, Sham Shui Po, KLN",
      tel: "3408 5678",
      lat: 22.340629,
      lng: 114.15231,
      requiresFerry: false,
      tags: ["深水埗", "長沙灣", "荔枝角", "石硤尾", "CMC"],
    },
    {
      code: "KWH",
      nameTc: "廣華醫院",
      nameEn: "Kwong Wah Hospital",
      region: "kln",
      regionTc: "九龍",
      regionEn: "Kowloon",
      districtTc: "油尖旺區（油麻地）",
      districtEn: "Yau Tsim Mong (Yau Ma Tei)",
      clusterTc: "九龍中醫院聯網",
      clusterEn: "Kowloon Central Cluster",
      addressTc: "九龍窩打老道25號",
      addressEn: "25 Waterloo Road, KLN",
      tel: "2332 2311",
      lat: 22.31429,
      lng: 114.1721,
      requiresFerry: false,
      tags: ["油麻地", "旺角", "大角咀", "九龍塘", "何文田", "油尖旺", "KWH"],
    },
    {
      code: "QEH",
      nameTc: "伊利沙伯醫院",
      nameEn: "Queen Elizabeth Hospital",
      region: "kln",
      regionTc: "九龍",
      regionEn: "Kowloon",
      districtTc: "油尖旺區（京士柏）",
      districtEn: "Yau Tsim Mong (King's Park)",
      clusterTc: "九龍中醫院聯網",
      clusterEn: "Kowloon Central Cluster",
      addressTc: "九龍加士居道30號",
      addressEn: "30 Gascoigne Road, KLN",
      tel: "3506 8888",
      lat: 22.30886,
      lng: 114.17519,
      requiresFerry: false,
      tags: ["佐敦", "尖沙咀", "紅磡", "京士柏", "油尖旺", "九龍城", "QEH"],
    },
    {
      code: "UCH",
      nameTc: "基督教聯合醫院",
      nameEn: "United Christian Hospital",
      region: "kln",
      regionTc: "九龍",
      regionEn: "Kowloon",
      districtTc: "觀塘區",
      districtEn: "Kwun Tong",
      clusterTc: "九龍東醫院聯網",
      clusterEn: "Kowloon East Cluster",
      addressTc: "九龍觀塘協和街130號",
      addressEn: "130 Hip Wo Street, Kwun Tong, KLN",
      tel: "2379 9611",
      lat: 22.322291,
      lng: 114.2279,
      requiresFerry: false,
      tags: ["觀塘", "秀茂坪", "藍田", "牛頭角", "九龍灣", "黃大仙", "九龍東", "UCH"],
    },
    {
      code: "AHN",
      nameTc: "雅麗氏何妙齡那打素醫院",
      nameEn: "Alice Ho Miu Ling Nethersole Hospital",
      region: "nt",
      regionTc: "新界及離島",
      regionEn: "New Territories & Islands",
      districtTc: "大埔區",
      districtEn: "Tai Po",
      clusterTc: "新界東醫院聯網",
      clusterEn: "New Territories East Cluster",
      addressTc: "新界大埔全安路11號",
      addressEn: "11 Chuen On Road, Tai Po, NT",
      tel: "2689 2000",
      lat: 22.458696,
      lng: 114.17479,
      requiresFerry: false,
      tags: ["大埔", "太和", "大埔那打素", "AHNH"],
    },
    {
      code: "NDH",
      nameTc: "北區醫院",
      nameEn: "North District Hospital",
      region: "nt",
      regionTc: "新界及離島",
      regionEn: "New Territories & Islands",
      districtTc: "北區（上水）",
      districtEn: "North (Sheung Shui)",
      clusterTc: "新界東醫院聯網",
      clusterEn: "New Territories East Cluster",
      addressTc: "新界上水保健路9號",
      addressEn: "9 Po Kin Road, Sheung Shui, New Territories",
      tel: "2683 8888",
      lat: 22.496832,
      lng: 114.12456,
      requiresFerry: false,
      tags: ["上水", "粉嶺", "北區", "NDH"],
    },
    {
      code: "NLT",
      nameTc: "北大嶼山醫院",
      nameEn: "North Lantau Hospital",
      region: "nt",
      regionTc: "新界及離島",
      regionEn: "New Territories & Islands",
      districtTc: "離島區（東涌）",
      districtEn: "Islands (Tung Chung)",
      clusterTc: "九龍西醫院聯網",
      clusterEn: "Kowloon West Cluster",
      addressTc: "大嶼山東涌松仁路8號",
      addressEn: "8 Chung Yan Road, Tung Chung, Lantau Island",
      tel: "3467 7000",
      lat: 22.282571,
      lng: 113.93914,
      requiresFerry: false,
      tags: ["東涌", "大嶼山", "機場", "離島", "NLTH"],
    },
    {
      code: "POH",
      nameTc: "博愛醫院",
      nameEn: "Pok Oi Hospital",
      region: "nt",
      regionTc: "新界及離島",
      regionEn: "New Territories & Islands",
      districtTc: "元朗區",
      districtEn: "Yuen Long",
      clusterTc: "新界西醫院聯網",
      clusterEn: "New Territories West Cluster",
      addressTc: "新界元朗坳頭",
      addressEn: "Au Tau, Yuen Long, NT",
      tel: "2486 8000",
      lat: 22.44523,
      lng: 114.04159,
      requiresFerry: false,
      tags: ["元朗", "錦田", "坳頭", "POH"],
    },
    {
      code: "PWH",
      nameTc: "威爾斯親王醫院",
      nameEn: "Prince of Wales Hospital",
      region: "nt",
      regionTc: "新界及離島",
      regionEn: "New Territories & Islands",
      districtTc: "沙田區",
      districtEn: "Sha Tin",
      clusterTc: "新界東醫院聯網",
      clusterEn: "New Territories East Cluster",
      addressTc: "新界沙田銀城街30-32號",
      addressEn: "30-32 Ngan Shing Street, Shatin, NT",
      tel: "3505 2211",
      lat: 22.379939,
      lng: 114.20129,
      requiresFerry: false,
      tags: ["沙田", "馬鞍山", "大圍", "第一城", "PWH"],
    },
    {
      code: "PMH",
      nameTc: "瑪嘉烈醫院",
      nameEn: "Princess Margaret Hospital",
      region: "nt",
      regionTc: "新界及離島",
      regionEn: "New Territories & Islands",
      districtTc: "葵青區（葵涌）",
      districtEn: "Kwai Tsing (Kwai Chung)",
      clusterTc: "九龍西醫院聯網",
      clusterEn: "Kowloon West Cluster",
      addressTc: "新界葵涌瑪嘉烈醫院路2-10號",
      addressEn: "2-10 Princess Margaret Hospital Road, Kwai Chung, New Territories",
      tel: "2990 1111",
      lat: 22.340057,
      lng: 114.1347,
      requiresFerry: false,
      tags: ["葵涌", "青衣", "葵青", "荔景", "美孚", "九龍西", "PMH"],
    },
    {
      code: "SJH",
      nameTc: "長洲醫院",
      nameEn: "St John Hospital",
      region: "nt",
      regionTc: "新界及離島",
      regionEn: "New Territories & Islands",
      districtTc: "離島區（長洲）",
      districtEn: "Islands (Cheung Chau)",
      clusterTc: "港島東醫院聯網",
      clusterEn: "Hong Kong East Cluster",
      addressTc: "長洲東灣長洲醫院路",
      addressEn: "Cheung Chau Hospital Road, Tung Wan, Cheung Chau",
      tel: "2986 2100",
      lat: 22.208059,
      lng: 114.03151,
      requiresFerry: true,
      tags: ["長洲", "離島", "渡輪", "SJH"],
    },
    {
      code: "TSH",
      nameTc: "天水圍醫院",
      nameEn: "Tin Shui Wai Hospital",
      region: "nt",
      regionTc: "新界及離島",
      regionEn: "New Territories & Islands",
      districtTc: "元朗區（天水圍）",
      districtEn: "Yuen Long (Tin Shui Wai)",
      clusterTc: "新界西醫院聯網",
      clusterEn: "New Territories West Cluster",
      addressTc: "新界天水圍天壇街11號",
      addressEn: "11 Tin Tan Street, Tin Shui Wai, NT",
      tel: "3513 5000",
      lat: 22.458704,
      lng: 113.99585,
      requiresFerry: false,
      tags: ["天水圍", "元朗", "流浮山", "TSWH"],
    },
    {
      code: "TKO",
      nameTc: "將軍澳醫院",
      nameEn: "Tseung Kwan O Hospital",
      region: "nt",
      regionTc: "新界及離島",
      regionEn: "New Territories & Islands",
      districtTc: "西貢區（將軍澳）",
      districtEn: "Sai Kung (Tseung Kwan O)",
      clusterTc: "九龍東醫院聯網",
      clusterEn: "Kowloon East Cluster",
      addressTc: "將軍澳坑口寶寧里2號",
      addressEn: "No. 2 Po Ning Lane, Hang Hau, Tseung Kwan O",
      tel: "2208 0111",
      lat: 22.317964,
      lng: 114.27021,
      requiresFerry: false,
      tags: ["將軍澳", "坑口", "寶琳", "西貢", "九龍東", "TKOH"],
    },
    {
      code: "TMH",
      nameTc: "屯門醫院",
      nameEn: "Tuen Mun Hospital",
      region: "nt",
      regionTc: "新界及離島",
      regionEn: "New Territories & Islands",
      districtTc: "屯門區",
      districtEn: "Tuen Mun",
      clusterTc: "新界西醫院聯網",
      clusterEn: "New Territories West Cluster",
      addressTc: "新界屯門青松觀路23號",
      addressEn: "23 Tsing Chung Koon Road, Tuen Mun, NT",
      tel: "2468 5111",
      lat: 22.40708,
      lng: 113.97621,
      requiresFerry: false,
      tags: ["屯門", "兆康", "黃金海岸", "TMH"],
    },
    {
      code: "YCH",
      nameTc: "仁濟醫院",
      nameEn: "Yan Chai Hospital",
      region: "nt",
      regionTc: "新界及離島",
      regionEn: "New Territories & Islands",
      districtTc: "荃灣區",
      districtEn: "Tsuen Wan",
      clusterTc: "九龍西醫院聯網",
      clusterEn: "Kowloon West Cluster",
      addressTc: "新界荃灣仁濟街7-11號",
      addressEn: "7-11 Yan Chai Street, Tsuen Wan, NT",
      tel: "2417 8383",
      lat: 22.369548,
      lng: 114.11956,
      requiresFerry: false,
      tags: ["荃灣", "深井", "葵青", "YCH"],
    },
  ];

  const META_BY_TC = Object.fromEntries(HOSPITALS_META.map((item) => [item.nameTc, item]));
  const META_BY_EN_NORM = Object.fromEntries(
    HOSPITALS_META.map((item) => [item.nameEn.replace(/\./g, "").toLowerCase(), item])
  );

  function parseDurationMinutes(text) {
    if (!text) return null;
    const cleaned = String(text).trim();
    if (["不適用", "N/A", "搶救", "resuscitation"].some((tok) => cleaned.includes(tok))) {
      return null;
    }
    const m = cleaned.match(/(\d+(?:\.\d+)?)/);
    if (!m) return null;

    const value = parseFloat(m[1]);
    const isHours = cleaned.includes("小時") || cleaned.toLowerCase().includes("hour");
    let minutes = isHours ? value * 60.0 : value;

    const lower = cleaned.toLowerCase();
    if (cleaned.includes("超過") || lower.includes("over") || lower.includes("exceed")) {
      minutes += 15.0;
    } else if (cleaned.includes("少於") || lower.includes("less")) {
      minutes = Math.max(1.0, minutes - 1.0);
    }

    return Math.round(minutes);
  }

  return {
    DISTRICTS,
    DISTRICT_BY_ID,
    HOSPITALS_META,
    META_BY_TC,
    META_BY_EN_NORM,
    parseDurationMinutes,
    haversineKm,
    isOnCheungChau,
    estimateTravel,
    getWaitStatus,
    formatDuration,
    formatDurationZh: (m) => formatDuration(m, "zh"),
  };
})();
