/**
 * The treatment stories behind the demo data: each case is a sequence of
 * visits that follow from one another (pain → root canal → next sittings →
 * crown → fitting), with the reason, findings, diagnosis, plan and drugs of
 * every visit. Used by seed-demo-realism.ts, which plays them over the demo
 * appointments, so a patient's record reads like one person's care instead of
 * unrelated visits drawn at random.
 */
export type Rand = {
  int: (min: number, max: number) => number;
  pick: <T>(items: readonly T[]) => T;
  chance: (p: number) => boolean;
};

export type AgeGroup = 'child' | 'teen' | 'adult' | 'senior';

/** Drug courses a visit may end with; the writer adapts them to the patient. */
export type Course = 'infection' | 'surgery' | 'pain' | 'childPain' | 'rinse' | null;

export interface Line {
  code: string;
  teeth?: number[];
  quantity?: number;
}

export interface Step {
  /** Work done; the first one with a price is the visit's main service. */
  lines: Line[];
  minutes: number;
  /** Speciality the dentist must have (dentist_profiles.specialties). */
  needs?: string;
  reason: string;
  found: string;
  diagnosis: string;
  plan: string;
  summary: string;
  course?: Course;
  /** Days after this visit the next one is due. */
  next?: [number, number];
}

export interface Case {
  kind: string;
  steps: Step[];
  /** Work proposed at the first visit; its priced steps become the plan's items. */
  planTitle?: string;
  /** The package is paid over the visits: share at the start, then the rest. */
  instalments?: 'monthly' | 'half';
}

const MOLARS = [16, 26, 36, 46, 17, 27, 47];
const PREMOLARS = [14, 15, 24, 25, 34, 35, 44, 45];
const INCISORS = [11, 12, 21, 22];
const BACK = [...MOLARS, ...PREMOLARS];

const REVIEW = (over: Partial<Step>): Step => ({
  lines: [{ code: 'TAI_KHAM' }],
  minutes: 15,
  reason: 'Tái khám theo hẹn',
  found: '',
  diagnosis: '',
  plan: '',
  summary: '',
  ...over,
});

const checkup = (r: Rand): Case => {
  const heavy = r.chance(0.45);
  const tartar = r.pick([
    'vùng răng cửa dưới',
    'mặt trong răng cửa dưới và mặt ngoài răng hàm trên',
    'rải rác hai hàm',
    'dưới nướu nhóm răng hàm dưới',
    'mặt trong hàm dưới, bên phải nhiều hơn',
  ]);
  const gum = heavy
    ? r.pick([
        'Nướu viền đỏ, chảy máu khi thăm khám',
        'Nướu sưng nhẹ kẽ răng 31–41',
        'Kẽ nướu nề đỏ vùng răng hàm',
        'Nướu dễ chảy máu, chưa có túi nha chu',
      ])
    : r.pick(['Nướu hồng, săn chắc', 'Nướu bình thường, không túi nha chu', 'Nướu viền hơi đỏ']);
  const teeth = r.pick([
    'Không phát hiện răng sâu.',
    'Các miếng trám cũ còn khít.',
    'Có vết dính màu do cà phê, trà.',
    'R36 miếng trám cũ hơi mòn, theo dõi.',
    'Mòn nhẹ mặt nhai răng hàm, chưa ê.',
    'Khớp cắn ổn định, không răng lung lay.',
    'R48 mọc thẳng, chưa cần nhổ.',
  ]);
  return {
    kind: 'checkup',
    steps: [
      {
        lines: [{ code: 'KHAM_TQ' }, { code: 'CAO_VOI' }],
        minutes: 30,
        reason: heavy
          ? r.pick([
              'Chảy máu chân răng khi chải',
              'Hôi miệng, răng ố vàng',
              'Nướu sưng, khó chịu khi chải răng',
            ])
          : r.pick([
              'Khám tổng quát, lấy cao răng',
              'Lâu chưa kiểm tra răng',
              'Kiểm tra răng, cạo vôi',
              'Khám răng theo gói công ty',
            ]),
        found: `Cao răng độ ${heavy ? 'II' : 'I'} ${tartar}. ${gum}. ${teeth}`,
        diagnosis: heavy ? 'Viêm nướu do mảng bám, cao răng độ II' : 'Cao răng độ I',
        plan: r.pick([
          'Cạo vôi, đánh bóng hai hàm. Hướng dẫn dùng chỉ nha khoa. Tái khám sau 6 tháng.',
          'Cạo vôi, đánh bóng. Hướng dẫn chải răng đúng cách, kiểm tra 6 tháng một lần.',
          'Cạo vôi hai hàm. Khuyên thay bàn chải lông mềm, tái khám sau 6 tháng.',
        ]),
        summary: 'Đã cạo vôi, đánh bóng hai hàm. Hẹn kiểm tra định kỳ sau 6 tháng.',
        course: heavy && r.chance(0.3) ? 'rinse' : null,
      },
    ],
  };
};

const caries = (r: Rand): Case => {
  const t = r.pick(BACK);
  const [reason, found, diagnosis] = r.pick([
    [
      `Ê buốt răng hàm khi ăn ngọt`,
      `R${t} lỗ sâu mặt nhai, đáy mềm, thổi hơi đau nhẹ, hết ngay. Tủy còn sống.`,
      `Sâu ngà R${t}`,
    ],
    [
      'Hay giắt thức ăn, ê khi uống lạnh',
      `R${t} sâu mặt bên, giắt thức ăn, gõ không đau. Tủy phản ứng bình thường.`,
      `Sâu ngà mặt bên R${t}`,
    ],
    [
      'Bong miếng trám cũ',
      `R${t} miếng trám cũ bong một phần, bờ hở, sâu tái phát quanh miếng trám.`,
      `Sâu tái phát R${t}`,
    ],
  ] as const);
  const steps: Step[] = [
    {
      lines: [{ code: 'KHAM_TQ' }, { code: 'TRAM_COMPOSITE', teeth: [t] }],
      minutes: 45,
      reason,
      found,
      diagnosis,
      plan: `Lấy sạch mô sâu, trám composite R${t}.`,
      summary: `Đã trám composite R${t}, chỉnh khớp cắn. Dặn ê nhẹ vài ngày đầu là bình thường.`,
      next: [5, 12],
    },
  ];
  if (r.chance(0.35)) {
    const u = r.pick(BACK.filter(x => x !== t));
    steps[0].plan += ` Hẹn trám tiếp R${u}.`;
    steps.push({
      lines: [{ code: r.chance(0.7) ? 'TRAM_COMPOSITE' : 'TRAM_GIC', teeth: [u] }],
      minutes: 30,
      reason: `Trám tiếp răng ${u} theo hẹn`,
      found: `R${t} miếng trám tốt, hết ê. R${u} sâu ngà nông mặt nhai.`,
      diagnosis: `Sâu ngà R${u}`,
      plan: `Trám R${u}. Kiểm tra định kỳ sau 6 tháng.`,
      summary: `Đã trám R${u}. Hoàn tất các răng sâu.`,
    });
  }
  return { kind: 'caries', steps };
};

const bigFilling = (r: Rand): Case => {
  const t = r.pick(MOLARS);
  return {
    kind: 'bigFilling',
    steps: [
      {
        lines: [
          { code: 'KHAM_TQ' },
          { code: 'CHUP_XQ', teeth: [t] },
          { code: 'TRAM_COMPOSITE_LON', teeth: [t] },
        ],
        minutes: 60,
        reason: 'Răng hàm vỡ một góc khi ăn nhai',
        found: `R${t} vỡ múi ngoài trên nướu, không lộ tủy. Phim quanh chóp bình thường.`,
        diagnosis: `Vỡ thân R${t} không tổn thương tủy`,
        plan: `Tái tạo thân răng R${t} bằng composite. Tư vấn bọc sứ nếu vỡ tiếp.`,
        summary: `Đã tái tạo thân R${t} bằng composite, chỉnh khớp cắn.`,
        next: [20, 40],
      },
    ],
  };
};

const neckWear = (r: Rand): Case => {
  const t = r.pick([14, 24, 34, 44, 13, 23]);
  const u = t + 1;
  return {
    kind: 'neckWear',
    steps: [
      {
        lines: [{ code: 'KHAM_TQ' }, { code: 'TRAM_CO_RANG', teeth: [t, u], quantity: 2 }],
        minutes: 45,
        reason: 'Ê buốt khi uống nước lạnh, khi chải răng',
        found: `Mòn cổ hình chêm R${t}, R${u}, lộ ngà, thổi hơi ê. Thói quen chải ngang.`,
        diagnosis: `Mòn cổ răng R${t}, R${u}`,
        plan: 'Trám cổ răng, đổi bàn chải lông mềm, chải dọc.',
        summary: `Đã trám cổ R${t}, R${u}. Hướng dẫn cách chải răng.`,
      },
    ],
  };
};

const sensitive = (): Case => ({
  kind: 'sensitive',
  steps: [
    {
      lines: [{ code: 'KHAM_TQ' }, { code: 'DIEU_TRI_E_BUOT' }],
      minutes: 30,
      reason: 'Ê buốt nhiều răng khi uống lạnh',
      found: 'Tụt nướu nhẹ 1–2 mm vùng răng hàm nhỏ hai bên, lộ ngà, không sâu răng.',
      diagnosis: 'Nhạy cảm ngà do tụt nướu',
      plan: 'Bôi thuốc chống ê tại ghế, dùng kem chải răng cho răng nhạy cảm 4 tuần.',
      summary: 'Đã bôi thuốc chống ê buốt. Theo dõi sau 4 tuần nếu còn ê.',
    },
  ],
});

const endo = (r: Rand): Case => {
  const t = r.pick([...MOLARS, ...MOLARS, ...PREMOLARS, ...INCISORS]);
  const code = MOLARS.includes(t)
    ? 'TUY_RANG_HAM'
    : PREMOLARS.includes(t)
      ? 'TUY_TIEN_HAM'
      : 'TUY_RANG_CUA';
  const front = INCISORS.includes(t);
  const abscess = r.chance(0.35);
  const steps: Step[] = [
    {
      lines: [{ code: 'KHAM_CAP_CUU' }, { code: 'CHUP_XQ', teeth: [t] }, { code, teeth: [t] }],
      minutes: 45,
      needs: 'NOI_NHA',
      reason: abscess ? 'Sưng đau vùng má, đau khi cắn' : 'Đau nhức răng dữ dội về đêm',
      found: abscess
        ? `R${t} sâu lớn, gõ đau nhiều, nướu tương ứng sưng. Phim có thấu quang quanh chóp.`
        : `R${t} sâu sát tủy, đau tự phát, lạnh gây đau kéo dài. Phim quanh chóp dây chằng còn đều.`,
      diagnosis: abscess ? `Viêm quanh chóp cấp R${t}` : `Viêm tủy không hồi phục R${t}`,
      plan: `Điều trị tủy R${t} trong 3 lần hẹn${front ? '' : ', sau đó bọc sứ bảo vệ răng'}.`,
      summary: `Đã gây tê, mở tủy R${t}, lấy tủy, bơm rửa, băng thuốc và trám tạm.`,
      course: abscess ? 'infection' : 'pain',
      next: [5, 9],
    },
    REVIEW({
      minutes: 30,
      needs: 'NOI_NHA',
      reason: `Điều trị tủy lần 2 răng ${t}`,
      found: `R${t} hết đau tự phát, gõ còn ê nhẹ, trám tạm còn kín.`,
      diagnosis: `R${t} đang điều trị tủy`,
      plan: 'Sửa soạn ống tủy, thay băng thuốc.',
      summary: `Đã đo chiều dài, sửa soạn ống tủy R${t}, thay băng thuốc.`,
      next: [5, 9],
    }),
    REVIEW({
      minutes: 45,
      needs: 'NOI_NHA',
      reason: `Trám bít ống tủy răng ${t}`,
      found: `R${t} không đau, ống tủy khô sạch.`,
      diagnosis: `R${t} đủ điều kiện trám bít`,
      plan: front
        ? 'Trám bít và phục hồi thân răng.'
        : 'Trám bít ống tủy. Hẹn làm mão sứ sau 1–2 tuần.',
      summary: `Đã trám bít ống tủy R${t} bằng gutta-percha, phim kiểm tra đủ chiều dài.`,
      next: [7, 16],
    }),
  ];
  if (!front) {
    const crown = r.pick([
      'MAO_SU_KIM_LOAI',
      'MAO_SU_TITAN',
      'MAO_SU_TITAN',
      'MAO_SU_ZIRCONIA',
      'MAO_SU_ZIRCONIA',
    ]);
    steps.push(
      {
        lines: [
          ...(r.chance(0.4) ? [{ code: 'CHOT_TAI_TAO_CUI', teeth: [t] }] : []),
          { code: crown, teeth: [t] },
        ],
        minutes: 60,
        needs: 'PHUC_HINH',
        reason: `Bọc sứ răng ${t} sau điều trị tủy`,
        found: `R${t} đã điều trị tủy, thân răng còn khoảng một nửa, mô quanh răng lành.`,
        diagnosis: `R${t} đã điều trị tủy, mất nhiều mô`,
        plan: `Mài cùi, lấy dấu, gắn mão tạm R${t}. Hẹn gắn mão sứ sau 5–7 ngày.`,
        summary: `Đã mài cùi, lấy dấu và gắn mão tạm R${t}. Chờ labo.`,
        next: [5, 8],
      },
      REVIEW({
        minutes: 30,
        needs: 'PHUC_HINH',
        reason: `Gắn mão sứ răng ${t}`,
        found: `Mão sứ R${t} khít sát, màu phù hợp, tiếp xúc bên tốt.`,
        diagnosis: `Hoàn tất phục hình R${t}`,
        plan: 'Gắn vĩnh viễn, hướng dẫn vệ sinh quanh mão. Kiểm tra sau 6 tháng.',
        summary: `Đã gắn vĩnh viễn mão sứ R${t}, chỉnh khớp cắn.`,
      }),
    );
  }
  return { kind: 'endo', steps, planTitle: front ? undefined : `Điều trị tủy và bọc sứ răng ${t}` };
};

const extraction = (r: Rand): Case => {
  const t = r.pick([17, 27, 37, 47, 16, 26, 46, 14, 24]);
  const steps: Step[] = [
    {
      lines: [
        { code: 'KHAM_TQ' },
        { code: 'CHUP_XQ', teeth: [t] },
        { code: r.chance(0.7) ? 'NHO_RANG' : 'NHO_RANG_KHO', teeth: [t] },
      ],
      minutes: 45,
      reason: 'Răng lung lay, đau khi nhai',
      found: `R${t} lung lay độ III, tiêu xương trên phim quá 2/3 chân răng, túi sâu 8 mm.`,
      diagnosis: `R${t} viêm quanh răng nặng, không bảo tồn được`,
      plan: `Nhổ R${t} dưới gây tê tại chỗ. Tư vấn phục hình sau 2–3 tháng.`,
      summary: `Đã nhổ R${t}, cầm máu tốt, dặn cắn gạc 30 phút.`,
      course: 'surgery',
      next: [6, 9],
    },
  ];
  if (r.chance(0.55))
    steps.push(
      REVIEW({
        reason: 'Kiểm tra vết nhổ răng',
        found: `Ổ nhổ R${t} lành tốt, không sưng, không viêm ổ răng.`,
        diagnosis: `Sau nhổ R${t}, lành thương bình thường`,
        plan: 'Vệ sinh bình thường, tư vấn làm răng thay thế.',
        summary: `Ổ nhổ R${t} lành tốt.`,
      }),
    );
  return { kind: 'extraction', steps };
};

const wisdom = (r: Rand): Case => {
  const lower = r.chance(0.7);
  const t = lower ? r.pick([38, 48]) : r.pick([18, 28]);
  return {
    kind: 'wisdom',
    planTitle: `Nhổ răng khôn ${t}`,
    steps: [
      {
        lines: [{ code: 'KHAM_TQ' }, { code: 'CHUP_PANO' }],
        minutes: 30,
        reason: r.pick([
          'Đau vùng răng khôn, há miệng khó',
          'Răng khôn hay giắt thức ăn, sưng lợi',
        ]),
        found: lower
          ? `R${t} mọc lệch gần tựa vào răng số 7, lợi trùm viêm. Phim toàn cảnh: chân răng cách ống thần kinh an toàn.`
          : `R${t} mọc lệch ra má, khó vệ sinh, niêm mạc má bị cắn.`,
        diagnosis: lower ? `R${t} mọc lệch, viêm lợi trùm` : `R${t} mọc lệch ngoài`,
        plan: `Điều trị viêm, hẹn nhổ R${t}.`,
        summary: `Đã bơm rửa lợi trùm, kê thuốc, hẹn nhổ R${t}.`,
        course: 'infection',
        next: [4, 9],
      },
      {
        lines: [{ code: lower ? 'NHO_RANG_KHON_NGAM' : 'NHO_RANG_KHON', teeth: [t] }],
        minutes: 45,
        reason: `Nhổ răng khôn ${t} theo hẹn`,
        found: `Vùng R${t} hết sưng, há miệng bình thường.`,
        diagnosis: `R${t} mọc lệch`,
        plan: `Nhổ R${t}${lower ? ', khâu 2 mũi, cắt chỉ sau 7 ngày' : ''}.`,
        summary: `Đã nhổ R${t}${lower ? ', chia chân răng, khâu 2 mũi' : ''}. Dặn chườm lạnh ngày đầu.`,
        course: 'surgery',
        next: [6, 8],
      },
      REVIEW({
        reason: lower ? 'Cắt chỉ sau nhổ răng khôn' : 'Kiểm tra sau nhổ răng khôn',
        found: 'Vết thương khô, không chảy máu, hết sưng.',
        diagnosis: `Sau nhổ R${t}, lành thương tốt`,
        plan: 'Súc miệng nước muối, ăn nhai bình thường.',
        summary: lower ? 'Đã cắt chỉ, vết thương lành tốt.' : 'Ổ nhổ lành tốt.',
      }),
    ],
  };
};

const gumFlap = (r: Rand): Case => {
  const t = r.pick([38, 48]);
  return {
    kind: 'gumFlap',
    steps: [
      {
        lines: [{ code: 'KHAM_CAP_CUU' }, { code: 'CAT_LOI', teeth: [t] }],
        minutes: 45,
        reason: 'Lợi trùm răng khôn sưng, đau khi nhai',
        found: `Lợi trùm phủ mặt xa R${t}, sưng đỏ. R${t} mọc thẳng, đủ chỗ.`,
        diagnosis: `Viêm lợi trùm R${t}`,
        plan: 'Cắt lợi trùm, giữ lại răng khôn.',
        summary: `Đã cắt lợi trùm R${t}, cầm máu tốt.`,
        course: 'surgery',
        next: [6, 9],
      },
      REVIEW({
        reason: 'Kiểm tra sau cắt lợi trùm',
        found: `Lợi quanh R${t} lành, không sưng.`,
        diagnosis: 'Lành thương tốt',
        plan: 'Vệ sinh kỹ mặt xa răng khôn.',
        summary: 'Lợi lành tốt, hết đau.',
      }),
    ],
  };
};

const perio = (r: Rand): Case => ({
  kind: 'perio',
  planTitle: 'Điều trị viêm nha chu',
  steps: [
    {
      lines: [{ code: 'KHAM_TQ' }, { code: 'CHUP_PANO' }],
      minutes: 30,
      reason: r.pick(['Chảy máu chân răng, hôi miệng kéo dài', 'Răng hơi lung lay, tụt lợi']),
      found:
        'Túi nha chu 4–6 mm vùng răng hàm hai bên, chảy máu khi thăm dò. Phim: tiêu xương ngang 1/3 chân răng.',
      diagnosis: 'Viêm nha chu giai đoạn II',
      plan: 'Cạo vôi sâu, xử lý mặt chân răng, duy trì 3 tháng một lần.',
      summary: 'Đã khám, chụp phim, giải thích phác đồ điều trị nha chu.',
      course: 'rinse',
      next: [4, 10],
    },
    {
      lines: [{ code: 'CAO_VOI_SAU' }],
      minutes: 45,
      needs: 'NHA_CHU',
      reason: 'Cạo vôi sâu lần 1 theo hẹn',
      found: 'Cao răng dưới nướu nhiều hàm dưới, nướu dễ chảy máu.',
      diagnosis: 'Viêm nha chu giai đoạn II',
      plan: 'Cạo vôi sâu hàm dưới, hẹn điều trị hàm trên.',
      summary: 'Đã cạo vôi sâu, xử lý mặt chân răng hàm dưới.',
      next: [7, 12],
    },
    {
      lines: [{ code: 'DIEU_TRI_NHA_CHU' }],
      minutes: 45,
      needs: 'NHA_CHU',
      reason: 'Điều trị nha chu lần 2',
      found: 'Hàm dưới giảm viêm, túi còn 3–4 mm. Hàm trên còn cao răng dưới nướu.',
      diagnosis: 'Viêm nha chu đang ổn định',
      plan: 'Xử lý hàm trên, súc miệng Chlorhexidine 7 ngày.',
      summary: 'Đã xử lý túi nha chu hàm trên.',
      course: 'rinse',
      next: [28, 40],
    },
    REVIEW({
      needs: 'NHA_CHU',
      reason: 'Tái khám nha chu',
      found: 'Nướu săn, không chảy máu, túi dưới 3 mm.',
      diagnosis: 'Nha chu ổn định',
      plan: 'Duy trì cạo vôi 3–4 tháng một lần.',
      summary: 'Nha chu ổn định, chuyển sang giai đoạn duy trì.',
    }),
  ],
});

const crown = (r: Rand): Case => {
  const t = r.pick([16, 26, 36, 46, 15, 25, 45]);
  return {
    kind: 'crown',
    planTitle: `Bọc sứ răng ${t}`,
    steps: [
      {
        lines: [{ code: 'KHAM_TQ' }, { code: 'CHUP_XQ', teeth: [t] }],
        minutes: 30,
        reason: 'Răng đã lấy tủy bị nứt vỡ, muốn bọc sứ',
        found: `R${t} đã điều trị tủy ở nơi khác, vỡ múi trong. Phim: trám bít tốt, không thấu quang.`,
        diagnosis: `R${t} đã điều trị tủy, vỡ thân răng`,
        plan: `Bọc mão sứ R${t}.`,
        summary: `Đã khám, tư vấn loại mão sứ cho R${t}.`,
        next: [2, 10],
      },
      {
        lines: [
          { code: r.pick(['MAO_SU_TITAN', 'MAO_SU_ZIRCONIA', 'MAO_SU_CAO_CAP']), teeth: [t] },
        ],
        minutes: 60,
        needs: 'PHUC_HINH',
        reason: `Mài cùi, lấy dấu răng ${t}`,
        found: `R${t} không đau, mô quanh răng lành.`,
        diagnosis: `R${t} đã điều trị tủy, vỡ thân răng`,
        plan: 'Lấy dấu, gắn mão tạm, hẹn gắn mão sứ.',
        summary: `Đã mài cùi, lấy dấu, gắn mão tạm R${t}.`,
        next: [5, 8],
      },
      REVIEW({
        minutes: 30,
        needs: 'PHUC_HINH',
        reason: `Gắn mão sứ răng ${t}`,
        found: `Mão R${t} khít, màu hài hòa.`,
        diagnosis: `Hoàn tất phục hình R${t}`,
        plan: 'Gắn vĩnh viễn, kiểm tra sau 6 tháng.',
        summary: `Đã gắn mão sứ R${t}.`,
      }),
    ],
  };
};

const implant = (r: Rand): Case => {
  const t = r.pick([36, 46, 16, 26, 37, 47]);
  return {
    kind: 'implant',
    planTitle: `Cấy Implant răng ${t}`,
    instalments: 'half',
    steps: [
      {
        lines: [{ code: 'IMPLANT_TU_VAN', teeth: [t] }, { code: 'CHUP_CT' }],
        minutes: 45,
        needs: 'IMPLANT',
        reason: `Mất răng ${t}, muốn trồng răng`,
        found: `Mất R${t} trên 6 tháng, sống hàm rộng 7 mm, cao 11 mm trên CT. Răng đối diện chưa trồi.`,
        diagnosis: `Mất R${t}`,
        plan: `Cấy 1 trụ Implant R${t}, làm mão sau khoảng 3 tháng.`,
        summary: `Đã chụp CT, tư vấn và lập kế hoạch Implant R${t}.`,
        next: [6, 16],
      },
      {
        lines: [{ code: r.chance(0.75) ? 'IMPLANT_HAN_QUOC' : 'IMPLANT_CAO_CAP', teeth: [t] }],
        minutes: 60,
        needs: 'IMPLANT',
        reason: `Cấy trụ Implant răng ${t}`,
        found: 'Sức khỏe ổn định, huyết áp trong giới hạn, niêm mạc vùng cấy lành.',
        diagnosis: `Mất R${t}`,
        plan: 'Đặt trụ, khâu đóng, cắt chỉ sau 7–10 ngày.',
        summary: `Đã đặt trụ Implant R${t}, lực vặn 35 Ncm, khâu đóng.`,
        course: 'surgery',
        next: [7, 10],
      },
      REVIEW({
        needs: 'IMPLANT',
        reason: 'Cắt chỉ sau cấy Implant',
        found: 'Vết mổ lành, không sưng, không chảy dịch.',
        diagnosis: `Sau cấy Implant R${t}, lành thương tốt`,
        plan: 'Ăn nhai bên đối diện, kiểm tra tích hợp xương sau 6–8 tuần.',
        summary: 'Đã cắt chỉ, vết mổ lành tốt.',
        next: [45, 60],
      }),
      REVIEW({
        lines: [{ code: 'TAI_KHAM' }, { code: 'CHUP_XQ', teeth: [t] }],
        minutes: 30,
        needs: 'IMPLANT',
        reason: 'Kiểm tra tích hợp Implant',
        found: `Trụ R${t} vững, phim không thấu quang quanh trụ.`,
        diagnosis: `Implant R${t} tích hợp tốt`,
        plan: 'Hẹn lấy dấu làm mão trên Implant.',
        summary: `Implant R${t} tích hợp xương tốt.`,
        next: [28, 42],
      }),
      {
        lines: [{ code: 'MAO_TREN_IMPLANT', teeth: [t] }],
        minutes: 60,
        needs: 'IMPLANT',
        reason: `Lấy dấu, gắn mão trên Implant ${t}`,
        found: 'Nướu quanh trụ lành thương hồng hào.',
        diagnosis: `Implant R${t} đủ điều kiện phục hình`,
        plan: 'Gắn abutment và mão sứ, kiểm tra 6 tháng một lần.',
        summary: `Đã gắn mão sứ trên Implant R${t}.`,
      },
    ],
  };
};

const ortho = (r: Rand): Case => {
  const clear = r.chance(0.15);
  const code = clear ? 'CN_KHAY_TRONG' : r.chance(0.75) ? 'CN_MAC_CAI_KIM_LOAI' : 'CN_MAC_CAI_SU';
  const found = r.pick([
    [
      'Răng khấp khểnh, khó vệ sinh',
      'Chen chúc hàm trên 5 mm, hàm dưới 6 mm, khớp cắn loại I.',
      'Chen chúc răng, sai khớp cắn loại I',
    ],
    [
      'Răng hô, khó khép môi',
      'Độ cắn chìa 7 mm, khớp cắn loại II, răng cửa trên ngả trước.',
      'Sai khớp cắn loại II',
    ],
    [
      'Răng thưa vùng cửa',
      'Khe thưa 11–21 2 mm, thưa rải rác răng cửa trên.',
      'Răng thưa, sai khớp cắn loại I',
    ],
  ] as const);
  const steps: Step[] = [
    {
      lines: [{ code: 'CN_TU_VAN' }, { code: 'CHUP_PANO' }],
      minutes: 45,
      needs: 'CHINH_NHA',
      reason: found[0],
      found: found[1],
      diagnosis: found[2],
      plan: `Chỉnh nha ${clear ? 'bằng khay trong suốt' : 'mắc cài'}, dự kiến 18–24 tháng.`,
      summary: 'Đã lấy dấu, chụp phim, phân tích và tư vấn kế hoạch chỉnh nha.',
      next: [6, 14],
    },
    {
      lines: [{ code }],
      minutes: 60,
      needs: 'CHINH_NHA',
      reason: clear ? 'Nhận khay chỉnh nha đợt 1' : 'Gắn mắc cài hai hàm',
      found: 'Vệ sinh răng miệng tốt, không răng sâu.',
      diagnosis: found[2],
      plan: 'Tái khám 4 tuần một lần.',
      summary: clear
        ? 'Đã gắn attachment, giao khay 1–4, hướng dẫn đeo 22 giờ mỗi ngày.'
        : 'Đã gắn mắc cài hai hàm, dây NiTi .014, hướng dẫn vệ sinh.',
      next: [26, 32],
    },
  ];
  const progress = [
    'Răng bắt đầu dàn đều, đau nhẹ 2–3 ngày đầu.',
    'Chen chúc giảm khoảng 1/3, mắc cài còn đủ.',
    'Cung răng trên đều hơn, còn xoay nhẹ răng 12.',
    'Đang đóng khoảng, vệ sinh khá, nướu hồng.',
    'Khớp cắn cải thiện, đường giữa lệch 0,5 mm.',
    'Răng tương đối đều, tiếp tục đóng khoảng.',
    'Khớp răng hàm gần loại I, còn khe 1 mm vùng răng nanh.',
  ];
  progress.forEach((text, i) =>
    steps.push({
      lines: [{ code: 'CN_TAI_KHAM' }],
      minutes: 30,
      needs: 'CHINH_NHA',
      reason: `Tái khám chỉnh nha lần ${i + 1}`,
      found: text,
      diagnosis: `${found[2]}, đang chỉnh nha tháng ${i + 2}`,
      plan: 'Tiếp tục theo kế hoạch, hẹn 4 tuần.',
      summary: clear
        ? `Đã kiểm tra, giao khay ${i * 4 + 5}–${i * 4 + 8}.`
        : r.pick([
            'Đã thay dây cung và thun buộc.',
            'Đã siết dây, thay thun liên hàm.',
            'Đã thay dây cung lớn hơn.',
          ]),
      next: [26, 32],
    }),
  );
  return {
    kind: 'ortho',
    planTitle: clear ? 'Chỉnh nha khay trong suốt' : 'Chỉnh nha mắc cài hai hàm',
    instalments: 'monthly',
    steps,
  };
};

const whitening = (r: Rand): Case => ({
  kind: 'whitening',
  steps: [
    {
      lines: r.chance(0.65)
        ? [{ code: 'KHAM_TQ' }, { code: 'TAY_TRANG_PHONG_KHAM' }]
        : [{ code: 'KHAM_TQ' }, { code: 'TAY_TRANG_TAI_NHA' }],
      minutes: 60,
      reason: r.pick(['Răng ố vàng, muốn tẩy trắng', 'Muốn tẩy trắng răng trước đám cưới']),
      found: 'Răng nhiễm màu ngoại sinh, màu A3.5. Men răng tốt, không sâu, không ê.',
      diagnosis: 'Răng nhiễm màu ngoại sinh',
      plan: 'Tẩy trắng, kiêng thực phẩm sẫm màu 1 tuần.',
      summary: 'Đã tẩy trắng, răng lên khoảng 4 tông (A3.5 → A1).',
    },
  ],
});

const veneer = (): Case => {
  const teeth = [13, 12, 11, 21, 22, 23];
  return {
    kind: 'veneer',
    planTitle: 'Dán sứ Veneer 6 răng cửa trên',
    instalments: 'half',
    steps: [
      {
        lines: [{ code: 'KHAM_TQ' }],
        minutes: 30,
        reason: 'Răng cửa mòn, không đều màu, muốn dán sứ',
        found: 'Sáu răng trước trên mòn rìa cắn, trám cũ đổi màu R11, R21. Khớp cắn ổn định.',
        diagnosis: 'Răng cửa trên mòn, nhiễm màu',
        plan: 'Dán sứ Veneer 6 răng R13–R23.',
        summary: 'Đã chụp ảnh, lấy màu, tư vấn dán sứ.',
        next: [4, 12],
      },
      {
        lines: [{ code: 'MAT_DAN_SU', teeth, quantity: 6 }],
        minutes: 60,
        needs: 'PHUC_HINH',
        reason: 'Mài răng, lấy dấu dán sứ',
        found: 'Bệnh nhân đồng ý mẫu răng thử.',
        diagnosis: 'Răng cửa trên mòn, nhiễm màu',
        plan: 'Mài tối thiểu 0,5 mm, lấy dấu, gắn răng tạm.',
        summary: 'Đã mài răng, lấy dấu và gắn răng tạm R13–R23.',
        next: [7, 12],
      },
      REVIEW({
        minutes: 60,
        needs: 'PHUC_HINH',
        reason: 'Gắn mặt dán sứ',
        found: 'Sáu mặt dán khít sát, màu đồng đều.',
        diagnosis: 'Hoàn tất dán sứ R13–R23',
        plan: 'Đeo máng chống nghiến ban đêm, tái khám 6 tháng.',
        summary: 'Đã gắn 6 mặt dán sứ, bệnh nhân hài lòng.',
      }),
    ],
  };
};

const denture = (): Case => ({
  kind: 'denture',
  planTitle: 'Hàm giả tháo lắp',
  steps: [
    {
      lines: [{ code: 'KHAM_TQ' }, { code: 'HAM_THAO_LAP' }],
      minutes: 60,
      needs: 'PHUC_HINH',
      reason: 'Mất nhiều răng, ăn nhai khó',
      found: 'Mất nhóm răng hàm hai bên hàm dưới, sống hàm còn tốt, răng còn lại vững.',
      diagnosis: 'Mất răng từng phần hàm dưới',
      plan: 'Làm hàm tháo lắp nền nhựa hàm dưới: lấy dấu, thử răng, giao hàm.',
      summary: 'Đã lấy dấu hai hàm, ghi khớp cắn.',
      next: [5, 8],
    },
    REVIEW({
      minutes: 30,
      needs: 'PHUC_HINH',
      reason: 'Thử răng hàm tháo lắp',
      found: 'Răng thử cân đối, khớp cắn đúng.',
      diagnosis: 'Đang làm hàm tháo lắp',
      plan: 'Ép nhựa, giao hàm lần sau.',
      summary: 'Đã thử răng trên sáp, bệnh nhân đồng ý.',
      next: [5, 8],
    }),
    REVIEW({
      minutes: 30,
      needs: 'PHUC_HINH',
      reason: 'Nhận hàm tháo lắp',
      found: 'Hàm bám dính tốt, không cấn đau.',
      diagnosis: 'Hoàn tất hàm tháo lắp',
      plan: 'Tập ăn mềm tuần đầu, tháo hàm khi ngủ.',
      summary: 'Đã giao hàm, hướng dẫn tháo lắp và vệ sinh.',
    }),
  ],
});

const childCheckup = (r: Rand): Case => ({
  kind: 'childCheckup',
  steps: [
    {
      lines: [{ code: 'TE_KHAM' }, { code: 'TE_VECNI_FLUOR' }],
      minutes: 30,
      reason: r.pick(['Khám răng định kỳ cho bé', 'Phụ huynh muốn kiểm tra răng cho bé']),
      found: `${r.pick(['Bé hợp tác', 'Bé hơi sợ lúc đầu, sau hợp tác', 'Bé hợp tác tốt'])}. ${r.pick(['Mảng bám mặt ngoài răng hàm', 'Còn thức ăn giắt kẽ răng hàm sữa', 'Răng sạch, ít mảng bám'])}, ${r.pick(['chưa có lỗ sâu', 'men răng hơi đục ở răng cửa', 'răng hàm số 6 đang mọc'])}.`,
      diagnosis: 'Nguy cơ sâu răng trung bình',
      plan: 'Bôi vecni fluor, hướng dẫn phụ huynh chải răng cho bé 2 lần mỗi ngày.',
      summary: 'Đã bôi vecni fluor hai hàm. Hẹn kiểm tra sau 6 tháng.',
    },
  ],
});

const sealant = (r: Rand): Case => {
  const teeth = r.pick([
    [16, 26],
    [36, 46],
  ]);
  return {
    kind: 'sealant',
    steps: [
      {
        lines: [{ code: 'TE_KHAM' }, { code: 'TRAM_BIT_HO_RANH', teeth, quantity: 2 }],
        minutes: 45,
        reason: 'Phòng sâu răng hàm mới mọc cho bé',
        found: `R${teeth[0]}, R${teeth[1]} mới mọc, hố rãnh sâu, chưa sâu răng.`,
        diagnosis: `Hố rãnh sâu R${teeth[0]}, R${teeth[1]}`,
        plan: 'Trám bít hố rãnh, kiểm tra sau 6 tháng.',
        summary: `Đã trám bít hố rãnh R${teeth[0]}, R${teeth[1]}.`,
      },
    ],
  };
};

const babyFilling = (r: Rand): Case => {
  const t = r.pick([54, 64, 74, 84, 55, 65, 75, 85]);
  const u = r.pick([74, 84, 75, 85].filter(x => x !== t));
  const steps: Step[] = [
    {
      lines: [{ code: 'TE_KHAM' }, { code: 'TE_TRAM_RANG_SUA', teeth: [t] }],
      minutes: 30,
      reason: 'Bé kêu đau răng khi ăn kẹo',
      found: `R${t} sâu mặt nhai, chưa tới tủy. Bé hợp tác.`,
      diagnosis: `Sâu răng sữa R${t}`,
      plan: `Trám R${t}, hạn chế đồ ngọt buổi tối.`,
      summary: `Đã trám răng sữa R${t}.`,
      next: [6, 14],
    },
  ];
  if (r.chance(0.4))
    steps.push({
      lines: [{ code: 'TE_TRAM_RANG_SUA', teeth: [u] }],
      minutes: 30,
      reason: `Trám tiếp răng sữa ${u} cho bé`,
      found: `R${t} miếng trám tốt. R${u} sâu nông mặt bên.`,
      diagnosis: `Sâu răng sữa R${u}`,
      plan: 'Trám, kiểm tra lại sau 6 tháng.',
      summary: `Đã trám răng sữa R${u}.`,
    });
  return { kind: 'babyFilling', steps };
};

const babyTooth = (r: Rand): Case => {
  const t = r.pick([51, 61, 71, 81, 52, 62, 72, 82]);
  return {
    kind: 'babyTooth',
    steps: [
      {
        lines: [{ code: 'NHO_RANG_SUA', teeth: [t] }],
        minutes: 15,
        reason: 'Răng sữa lung lay, răng mới đã mọc phía trong',
        found: `R${t} lung lay độ II, răng vĩnh viễn thay thế đã nhú.`,
        diagnosis: `R${t} đến tuổi thay`,
        plan: `Nhổ R${t}, theo dõi răng vĩnh viễn mọc.`,
        summary: `Đã nhổ răng sữa R${t}, bé hợp tác tốt.`,
        course: r.chance(0.3) ? 'childPain' : null,
      },
    ],
  };
};

const babyPulp = (r: Rand): Case => {
  const t = r.pick([74, 84, 75, 85]);
  return {
    kind: 'babyPulp',
    steps: [
      {
        lines: [{ code: 'TE_KHAM' }, { code: 'TE_TUY_RANG_SUA', teeth: [t] }],
        minutes: 45,
        needs: 'NHA_TRE_EM',
        reason: 'Bé đau răng về đêm, không ngủ được',
        found: `R${t} sâu lớn lộ tủy, nướu chưa sưng, chưa tới tuổi thay.`,
        diagnosis: `Viêm tủy răng sữa R${t}`,
        plan: `Điều trị tủy R${t} để giữ chỗ cho răng vĩnh viễn.`,
        summary: `Đã lấy tủy buồng R${t}, đặt thuốc, trám tạm.`,
        course: 'childPain',
        next: [6, 10],
      },
      REVIEW({
        reason: 'Tái khám răng sữa đã điều trị tủy',
        found: `R${t} hết đau, trám tạm còn kín.`,
        diagnosis: `R${t} ổn định sau điều trị tủy`,
        plan: 'Trám kết thúc, theo dõi 3 tháng.',
        summary: `Đã trám kết thúc R${t}.`,
      }),
    ],
  };
};

type Entry = [number, (r: Rand) => Case];

/** How often each story comes up per age; the engine keeps those the dentist can do. */
export const STORIES: Record<AgeGroup, Entry[]> = {
  child: [
    [30, childCheckup],
    [18, sealant],
    [28, babyFilling],
    [16, babyTooth],
    [8, babyPulp],
  ],
  teen: [
    [35, checkup],
    [35, caries],
    [22, ortho],
  ],
  adult: [
    [34, checkup],
    [22, caries],
    [4, bigFilling],
    [5, neckWear],
    [3, sensitive],
    [13, endo],
    [3, extraction],
    [9, wisdom],
    [1.5, gumFlap],
    [4, perio],
    [2.5, crown],
    [2.2, implant],
    [7, ortho],
    [4, whitening],
    [0.5, veneer],
  ],
  senior: [
    [30, checkup],
    [16, caries],
    [4, bigFilling],
    [9, neckWear],
    [5, sensitive],
    [9, endo],
    [10, extraction],
    [9, perio],
    [4, crown],
    [5, implant],
    [3, denture],
  ],
};

/** The routine check-up a returning patient comes back for. */
export const recallCheckup = checkup;
export const recallChildCheckup = childCheckup;
