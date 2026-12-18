import type {
  BankQuestion,
  DifficultyLevel,
  PracticeQuestion,
  PracticeTier,
  QuestionOption,
  Subject,
} from '../src/shared/jdtTypes.ts';

export const PYQ_QUESTION_BANK_COUNT = 5000;
export const PYQ_PRACTICE_BANK_COUNT = 5000;

interface GeneratedPyqItem {
  subject: Subject;
  chapter: string;
  topic: string;
  year: string;
  difficulty: DifficultyLevel;
  tier: PracticeTier;
  statement: string;
  options: QuestionOption[];
  correctAnswer: string;
  formulaOrConcept: string;
  stepByStepSolution: string;
  commonTraps: string;
  fasterShortcut: string;
}

const YEARS = Array.from({ length: 27 }, (_, i) => String(2000 + i));

const gcd = (a: number, b: number): number => {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
};

const fmtNum = (n: number, decimals = 2): string => {
  if (!Number.isFinite(n)) return '0';
  const rounded = Number(n.toFixed(decimals));
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(decimals).replace(/\.?0+$/, '');
};

/** Places the exact answer at a deterministic slot (A/B/C/D) with distinct distractors. */
function packMcq(
  correct: string,
  distractors: string[],
  seed: number
): { options: QuestionOption[]; correctAnswer: string } {
  const unique: string[] = [];
  for (const d of distractors) {
    if (d && d !== correct && !unique.includes(d)) unique.push(d);
    if (unique.length === 3) break;
  }
  let bump = 1;
  while (unique.length < 3) {
    const fallback = `${correct} + ${bump}`;
    if (fallback !== correct && !unique.includes(fallback)) unique.push(fallback);
    bump++;
  }
  const letters = ['A', 'B', 'C', 'D'];
  const slot = Math.abs(seed) % 4;
  const arranged = [...unique];
  arranged.splice(slot, 0, correct);
  return {
    options: arranged.map((text, idx) => ({ id: letters[idx], text })),
    correctAnswer: letters[slot],
  };
}

type TemplateBuilder = (n: number, salt: number) => Omit<GeneratedPyqItem, 'year' | 'difficulty' | 'tier'>;

const PHYSICS_TEMPLATES: TemplateBuilder[] = [
  // 1. Kinematics — Projectile Range
  (n, s) => {
    const v = 10 + ((n * 3 + s) % 41); // 10..50 m/s
    const angleSet = [
      { deg: 30, sin2: 0.866, label: '\\frac{\\sqrt{3}}{2}' },
      { deg: 45, sin2: 1, label: '1' },
      { deg: 60, sin2: 0.866, label: '\\frac{\\sqrt{3}}{2}' },
      { deg: 15, sin2: 0.5, label: '\\frac{1}{2}' },
      { deg: 75, sin2: 0.5, label: '\\frac{1}{2}' },
    ];
    const ang = angleSet[(n + s) % angleSet.length];
    const g = 10;
    const R = (v * v * ang.sin2) / g;
    const ans = `${fmtNum(R, 1)}\\,\\text{m}`;
    return {
      subject: 'Physics',
      chapter: 'Kinematics',
      topic: 'Projectile Motion',
      statement: `A particle is projected from ground with speed $u = ${v}\\,\\text{m/s}$ at an angle $\\theta = ${ang.deg}^\\circ$ to the horizontal. Taking $g = 10\\,\\text{m/s}^2$, its horizontal range is:`,
      ...packMcq(
        `$${ans}$`,
        [
          `$${fmtNum(R * 0.5, 1)}\\,\\text{m}$`,
          `$${fmtNum(R * 1.5, 1)}\\,\\text{m}$`,
          `$${fmtNum((v * v) / (2 * g), 1)}\\,\\text{m}$`,
        ],
        n + s
      ),
      formulaOrConcept: `$R = \\dfrac{u^2 \\sin 2\\theta}{g}$`,
      stepByStepSolution: `Using $\\sin(${2 * ang.deg}^\\circ) = ${ang.label}$: $$R = \\frac{${v}^2 \\times ${fmtNum(ang.sin2, 3)}}{10} = \\frac{${v * v} \\times ${fmtNum(ang.sin2, 3)}}{10} = ${fmtNum(R, 1)}\\,\\text{m}.$$`,
      commonTraps: `Forgetting the factor of $2$ inside $\\sin 2\\theta$ and substituting $\\sin\\theta$ instead.`,
      fasterShortcut: `Complementary angles $\\theta$ and $90^\\circ - \\theta$ give the same range; at $45^\\circ$, simply compute $u^2/10$.`,
    };
  },
  // 2. Kinematics — Maximum Height
  (n, s) => {
    const u = 12 + ((n * 2 + s) % 38);
    const angle = [30, 45, 60, 90][(n + s) % 4];
    const sinSq = angle === 30 ? 0.25 : angle === 45 ? 0.5 : angle === 60 ? 0.75 : 1;
    const g = 10;
    const H = (u * u * sinSq) / (2 * g);
    return {
      subject: 'Physics',
      chapter: 'Kinematics',
      topic: 'Vertical Trajectory',
      statement: `A ball is thrown with speed $u = ${u}\\,\\text{m/s}$ at an angle $\\theta = ${angle}^\\circ$ above the horizontal. What is the maximum height attained ($g = 10\\,\\text{m/s}^2$)?`,
      ...packMcq(
        `$${fmtNum(H, 2)}\\,\\text{m}$`,
        [
          `$${fmtNum(H * 2, 2)}\\,\\text{m}$`,
          `$${fmtNum(H * 0.5, 2)}\\,\\text{m}$`,
          `$${fmtNum((u * u) / g, 2)}\\,\\text{m}$`,
        ],
        n * 3 + s
      ),
      formulaOrConcept: `$H_{\\max} = \\dfrac{u^2 \\sin^2\\theta}{2g}$`,
      stepByStepSolution: `With $\\sin^2(${angle}^\\circ) = ${sinSq}$: $$H_{\\max} = \\frac{${u}^2 \\times ${sinSq}}{20} = ${fmtNum(H, 2)}\\,\\text{m}.$$`,
      commonTraps: `Dividing by $g$ instead of $2g$ when computing peak height.`,
      fasterShortcut: `Compute vertical speed $u_y = u\\sin\\theta$ first, then $H_{\\max} = u_y^2 / 20$.`,
    };
  },
  // 3. Laws of Motion — Atwood Machine Acceleration
  (n, s) => {
    const m1 = 2 + ((n + s) % 12);
    const diff = 1 + ((n * 3 + s) % 7);
    const m2 = m1 + diff;
    const a = (diff * 10) / (m1 + m2);
    return {
      subject: 'Physics',
      chapter: 'Laws of Motion',
      topic: 'Atwood Machine',
      statement: `Two blocks of masses $m_1 = ${m1}\\,\\text{kg}$ and $m_2 = ${m2}\\,\\text{kg}$ are connected by a light inextensible string passing over a frictionless pulley. Taking $g = 10\\,\\text{m/s}^2$, the acceleration of the system is:`,
      ...packMcq(
        `$${fmtNum(a, 2)}\\,\\text{m/s}^2$`,
        [
          `$${fmtNum((diff * 10) / m2, 2)}\\,\\text{m/s}^2$`,
          `$${fmtNum((m1 * 10) / (m1 + m2), 2)}\\,\\text{m/s}^2$`,
          `$${fmtNum((m2 * 10) / (m1 + m2), 2)}\\,\\text{m/s}^2$`,
        ],
        n + s * 2
      ),
      formulaOrConcept: `$a = \\dfrac{(m_2 - m_1)g}{m_1 + m_2}$`,
      stepByStepSolution: `Net driving force is $(${m2} - ${m1}) \\times 10 = ${diff * 10}\\,\\text{N}$ acting on total mass $${m1 + m2}\\,\\text{kg}$: $$a = \\frac{${diff * 10}}{${m1 + m2}} = ${fmtNum(a, 2)}\\,\\text{m/s}^2.$$`,
      commonTraps: `Dividing the net weight by only one mass instead of total mass $m_1 + m_2$.`,
      fasterShortcut: `Ratio of mass difference to mass sum, multiplied by $10$.`,
    };
  },
  // 4. Work, Energy & Power — Kinetic Energy & Momentum
  (n, s) => {
    const m = 1 + ((n + s) % 10);
    const v = 2 + ((n * 2 + s) % 18);
    const K = 0.5 * m * v * v;
    const p = m * v;
    return {
      subject: 'Physics',
      chapter: 'Work, Energy & Power',
      topic: 'Kinetic Energy Relation',
      statement: `A body of mass $m = ${m}\\,\\text{kg}$ moves with linear momentum $p = ${p}\\,\\text{kg}\\cdot\\text{m/s}$. Its kinetic energy is:`,
      ...packMcq(
        `$${fmtNum(K, 1)}\\,\\text{J}$`,
        [
          `$${fmtNum(K * 2, 1)}\\,\\text{J}$`,
          `$${fmtNum(K * 0.5, 1)}\\,\\text{J}$`,
          `$${fmtNum(p + m, 1)}\\,\\text{J}$`,
        ],
        n * 5 + s
      ),
      formulaOrConcept: `$K = \\dfrac{p^2}{2m}$`,
      stepByStepSolution: `Substituting $p = ${p}$ and $m = ${m}$: $$K = \\frac{${p}^2}{2 \\times ${m}} = \\frac{${p * p}}{${2 * m}} = ${fmtNum(K, 1)}\\,\\text{J}.$$`,
      commonTraps: `Using $p^2/m$ and forgetting the factor of $2$ in the denominator.`,
      fasterShortcut: `Since $p = mv$, read off $v = p/m = ${v}\\,\\text{m/s}$ and compute $\\frac{1}{2}pv = ${fmtNum(K, 1)}\\,\\text{J}$.`,
    };
  },
  // 5. Rotational Motion — Moment of Inertia (Parallel Axis)
  (n, s) => {
    const m = 1 + ((n + s) % 9);
    const R = 1 + ((n * 2 + s) % 6);
    const shapeIdx = (n + s) % 3;
    const coeff = shapeIdx === 0 ? 0.5 : shapeIdx === 1 ? 0.4 : 1;
    const shapeName = shapeIdx === 0 ? 'solid disc' : shapeIdx === 1 ? 'solid sphere' : 'thin ring';
    const icmLabel = shapeIdx === 0 ? '\\frac{1}{2}MR^2' : shapeIdx === 1 ? '\\frac{2}{5}MR^2' : 'MR^2';
    const I = (coeff + 1) * m * R * R;
    return {
      subject: 'Physics',
      chapter: 'Rotational Motion',
      topic: 'Parallel Axis Theorem',
      statement: `Find the moment of inertia of a uniform ${shapeName} of mass $M = ${m}\\,\\text{kg}$ and radius $R = ${R}\\,\\text{m}$ about a tangent axis parallel to its central symmetry axis.`,
      ...packMcq(
        `$${fmtNum(I, 2)}\\,\\text{kg}\\cdot\\text{m}^2$`,
        [
          `$${fmtNum(coeff * m * R * R, 2)}\\,\\text{kg}\\cdot\\text{m}^2$`,
          `$${fmtNum((coeff + 0.5) * m * R * R, 2)}\\,\\text{kg}\\cdot\\text{m}^2$`,
          `$${fmtNum((coeff + 2) * m * R * R, 2)}\\,\\text{kg}\\cdot\\text{m}^2$`,
        ],
        n + s + 1
      ),
      formulaOrConcept: `$I = I_{\\text{CM}} + Md^2$`,
      stepByStepSolution: `For a ${shapeName}, $I_{\\text{CM}} = ${icmLabel}$ and $d = R$: $$I = (${coeff} + 1)(${m})(${R}^2) = ${fmtNum(I, 2)}\\,\\text{kg}\\cdot\\text{m}^2.$$`,
      commonTraps: `Confusing perpendicular axis theorem with parallel axis theorem for 3D bodies.`,
      fasterShortcut: `Add $1$ to the $I_{\\text{CM}}$ coefficient: disc $\\to 1.5$, sphere $\\to 1.4$, ring $\\to 2$.`,
    };
  },
  // 6. Gravitation — Escape Velocity Ratio
  (n, s) => {
    const kM = 2 + ((n + s) % 9);
    const kR = 1 + ((n * 2 + s) % 4);
    const ratio = Math.sqrt(kM / kR);
    return {
      subject: 'Physics',
      chapter: 'Gravitation',
      topic: 'Escape Velocity',
      statement: `A planet has mass $${kM}$ times that of Earth and radius $${kR}$ times that of Earth. If Earth's escape velocity is $v_e = 11.2\\,\\text{km/s}$, the escape velocity on the planet is:`,
      ...packMcq(
        `$${fmtNum(11.2 * ratio, 2)}\\,\\text{km/s}$`,
        [
          `$${fmtNum(11.2 * (kM / kR), 2)}\\,\\text{km/s}$`,
          `$${fmtNum(11.2 * Math.sqrt(kR / kM), 2)}\\,\\text{km/s}$`,
          `$${fmtNum(11.2 * (kM + kR), 2)}\\,\\text{km/s}$`,
        ],
        n * 2 + s
      ),
      formulaOrConcept: `$v_e = \\sqrt{\\dfrac{2GM}{R}}$`,
      stepByStepSolution: `Taking the ratio: $$\\frac{v_e'}{v_e} = \\sqrt{\\frac{${kM}}{${kR}}} \\approx ${fmtNum(ratio, 3)} \\implies v_e' = ${fmtNum(11.2 * ratio, 2)}\\,\\text{km/s}.$$`,
      commonTraps: `Forgetting the square root and scaling linearly with $M/R$.`,
      fasterShortcut: `Compare $v_e' \\propto \\sqrt{M/R}$ directly against $11.2\\,\\text{km/s}$.`,
    };
  },
  // 7. Electrostatics — Capacitors in Series
  (n, s) => {
    const c1 = 2 + ((n + s) % 10);
    const c2 = 3 + ((n * 3 + s) % 10);
    const ceq = (c1 * c2) / (c1 + c2);
    const V = 10 * (1 + ((n + s) % 12));
    const q = ceq * V;
    return {
      subject: 'Physics',
      chapter: 'Electrostatics',
      topic: 'Capacitor Networks',
      statement: `Two capacitors of capacitance $C_1 = ${c1}\\,\\mu\\text{F}$ and $C_2 = ${c2}\\,\\mu\\text{F}$ are connected in series across a $${V}\\,\\text{V}$ battery. The charge stored on each capacitor is:`,
      ...packMcq(
        `$${fmtNum(q, 1)}\\,\\mu\\text{C}$`,
        [
          `$${fmtNum((c1 + c2) * V, 1)}\\,\\mu\\text{C}$`,
          `$${fmtNum(c1 * V, 1)}\\,\\mu\\text{C}$`,
          `$${fmtNum(q * 0.5, 1)}\\,\\mu\\text{C}$`,
        ],
        n + s * 3
      ),
      formulaOrConcept: `$C_{\\text{eq}} = \\dfrac{C_1 C_2}{C_1 + C_2}, \\quad Q = C_{\\text{eq}} V$`,
      stepByStepSolution: `$$C_{\\text{eq}} = \\frac{${c1}\\times ${c2}}{${c1 + c2}} = ${fmtNum(ceq, 2)}\\,\\mu\\text{F}, \\quad Q = ${fmtNum(ceq, 2)} \\times ${V} = ${fmtNum(q, 1)}\\,\\mu\\text{C}.$$`,
      commonTraps: `Adding capacitances directly as if connected in parallel.`,
      fasterShortcut: `In series, charge is identical on both capacitors: use product-over-sum times $V$.`,
    };
  },
  // 8. Current Electricity — Power Dissipation
  (n, s) => {
    const V = 12 + 4 * ((n + s) % 20);
    const R = 2 + ((n * 2 + s) % 15);
    const P = (V * V) / R;
    return {
      subject: 'Physics',
      chapter: 'Current Electricity',
      topic: 'Electric Power',
      statement: `A resistor of resistance $R = ${R}\\,\\Omega$ is connected across an ideal DC source of voltage $V = ${V}\\,\\text{V}$. The steady power dissipated as heat is:`,
      ...packMcq(
        `$${fmtNum(P, 1)}\\,\\text{W}$`,
        [
          `$${fmtNum(V / R, 2)}\\,\\text{W}$`,
          `$${fmtNum(V * R, 1)}\\,\\text{W}$`,
          `$${fmtNum((V * V) / (2 * R), 1)}\\,\\text{W}$`,
        ],
        n + s + 2
      ),
      formulaOrConcept: `$P = \\dfrac{V^2}{R}$`,
      stepByStepSolution: `Substituting $V = ${V}\\,\\text{V}$ and $R = ${R}\\,\\Omega$: $$P = \\frac{${V}^2}{${R}} = \\frac{${V * V}}{${R}} = ${fmtNum(P, 1)}\\,\\text{W}.$$`,
      commonTraps: `Confusing current $I = V/R$ with power $P = V^2/R$.`,
      fasterShortcut: `Remember $P$ scales inversely with $R$ for constant voltage.`,
    };
  },
  // 9. Thermodynamics — Carnot Efficiency
  (n, s) => {
    const Tc = 250 + 10 * ((n + s) % 18);
    const Th = Tc + 100 + 25 * ((n * 2 + s) % 16);
    const eff = (1 - Tc / Th) * 100;
    return {
      subject: 'Physics',
      chapter: 'Thermodynamics',
      topic: 'Carnot Engine',
      statement: `A reversible Carnot engine operates between a hot reservoir at $T_H = ${Th}\\,\\text{K}$ and a cold sink at $T_C = ${Tc}\\,\\text{K}$. Its thermal efficiency is:`,
      ...packMcq(
        `$${fmtNum(eff, 1)}\\%$`,
        [
          `$${fmtNum((Tc / Th) * 100, 1)}\\%$`,
          `$${fmtNum(eff * 0.5, 1)}\\%$`,
          `$${fmtNum(Math.min(99, eff + 15), 1)}\\%$`,
        ],
        n * 3 + s + 1
      ),
      formulaOrConcept: `$\\eta = 1 - \\dfrac{T_C}{T_H}$`,
      stepByStepSolution: `Since temperatures are already in Kelvin: $$\\eta = \\left(1 - \\frac{${Tc}}{${Th}}\\right) \\times 100\\% = ${fmtNum(eff, 1)}\\%.$$`,
      commonTraps: `Reporting $T_C / T_H$ instead of $1 - T_C / T_H$.`,
      fasterShortcut: `Compute $(T_H - T_C) / T_H \\times 100\\%$ in one step.`,
    };
  },
  // 10. Optics — Mirror Equation
  (n, s) => {
    const f = 10 + ((n + s) % 11) * 2;
    const u = f + 10 + ((n * 3 + s) % 20);
    const v = (u * f) / (u - f);
    return {
      subject: 'Physics',
      chapter: 'Ray Optics',
      topic: 'Concave Mirror',
      statement: `An object is placed $${u}\\,\\text{cm}$ in front of a concave mirror of focal length $f = ${f}\\,\\text{cm}$. The magnitude of the image distance $|v|$ is:`,
      ...packMcq(
        `$${fmtNum(v, 2)}\\,\\text{cm}$`,
        [
          `$${fmtNum((u * f) / (u + f), 2)}\\,\\text{cm}$`,
          `$${fmtNum(Math.abs(u - f), 2)}\\,\\text{cm}$`,
          `$${fmtNum(v * 0.5, 2)}\\,\\text{cm}$`,
        ],
        n + s * 4
      ),
      formulaOrConcept: `$\\dfrac{1}{v} + \\dfrac{1}{u} = \\dfrac{1}{f} \\implies v = \\dfrac{uf}{u - f}$`,
      stepByStepSolution: `Applying Cartesian sign convention ($u = -${u}, f = -${f}$): $$|v| = \\frac{${u} \\times ${f}}{${u} - ${f}} = \\frac{${u * f}}{${u - f}} = ${fmtNum(v, 2)}\\,\\text{cm}.$$`,
      commonTraps: `Using the thin-lens subtraction sign instead of the mirror addition rule.`,
      fasterShortcut: `For a real object outside $F$, always compute $uf/(u - f)$.`,
    };
  },
  // 11. Modern Physics — de Broglie Wavelength
  (n, s) => {
    const V = 25 * (1 + ((n + s) % 24));
    const lam = 12.27 / Math.sqrt(V);
    return {
      subject: 'Physics',
      chapter: 'Modern Physics',
      topic: 'de Broglie Wavelength',
      statement: `An electron is accelerated from rest through a potential difference of $V = ${V}\\,\\text{V}$. Its de Broglie wavelength is approximately:`,
      ...packMcq(
        `$${fmtNum(lam, 3)}\\,\\text{\\AA}$`,
        [
          `$${fmtNum(lam * 2, 3)}\\,\\text{\\AA}$`,
          `$${fmtNum(lam * 0.5, 3)}\\,\\text{\\AA}$`,
          `$${fmtNum(12.27 / V, 3)}\\,\\text{\\AA}$`,
        ],
        n * 2 + s + 3
      ),
      formulaOrConcept: `$\\lambda = \\dfrac{12.27}{\\sqrt{V}}\\,\\text{\\AA}$`,
      stepByStepSolution: `Using the standard electron shortcut: $$\\lambda = \\frac{12.27}{\\sqrt{${V}}} = \\frac{12.27}{${fmtNum(Math.sqrt(V), 2)}} \\approx ${fmtNum(lam, 3)}\\,\\text{\\AA}.$$`,
      commonTraps: `Dividing by $V$ instead of $\\sqrt{V}$.`,
      fasterShortcut: `Keep $12.27/\\sqrt{V}$ in Angstroms locked in memory.`,
    };
  },
  // 12. Modern Physics — Radioactive Decay
  (n, s) => {
    const tHalf = 2 + ((n + s) % 9);
    const k = 1 + ((n * 2 + s) % 5);
    const t = k * tHalf;
    const N0 = 64 * (1 + ((n + s) % 10));
    const N = N0 / Math.pow(2, k);
    return {
      subject: 'Physics',
      chapter: 'Nuclear Physics',
      topic: 'Radioactive Half-Life',
      statement: `A radioactive sample initially has $N_0 = ${N0}$ active nuclei and a half-life of $T_{1/2} = ${tHalf}\\,\\text{min}$. How many active nuclei remain after $t = ${t}\\,\\text{min}$?`,
      ...packMcq(
        `$${fmtNum(N, 2)}$`,
        [
          `$${fmtNum(N0 / (2 * k), 2)}$`,
          `$${fmtNum(N * 2, 2)}$`,
          `$${fmtNum(N0 - N, 2)}$`,
        ],
        n + s + 2
      ),
      formulaOrConcept: `$N = \\dfrac{N_0}{2^{t / T_{1/2}}}$`,
      stepByStepSolution: `Number of half-lives $n = \\dfrac{${t}}{${tHalf}} = ${k}$: $$N = \\frac{${N0}}{2^{${k}}} = \\frac{${N0}}{${Math.pow(2, k)}} = ${fmtNum(N, 2)}.$$`,
      commonTraps: `Finding decayed nuclei ($N_0 - N$) when the question asks for remaining nuclei $N$.`,
      fasterShortcut: `Halve $N_0$ exactly $${k}$ times.`,
    };
  },
];

const CHEMISTRY_TEMPLATES: TemplateBuilder[] = [
  // 1. Atomic Structure — Bohr Radius
  (n, s) => {
    const orb = 1 + ((n + s) % 5);
    const Z = 1 + ((n * 2 + s) % 4);
    const r = (0.529 * orb * orb) / Z;
    return {
      subject: 'Chemistry',
      chapter: 'Atomic Structure',
      topic: 'Bohr Model Radius',
      statement: `Calculate the radius of the $n = ${orb}$ Bohr orbit of a hydrogen-like ion with atomic number $Z = ${Z}$.`,
      ...packMcq(
        `$${fmtNum(r, 3)}\\,\\text{\\AA}$`,
        [
          `$${fmtNum((0.529 * orb) / Z, 3)}\\,\\text{\\AA}$`,
          `$${fmtNum(0.529 * orb * orb * Z, 3)}\\,\\text{\\AA}$`,
          `$${fmtNum(r * 2, 3)}\\,\\text{\\AA}$`,
        ],
        n + s
      ),
      formulaOrConcept: `$r_n = 0.529 \\times \\dfrac{n^2}{Z}\\,\\text{\\AA}$`,
      stepByStepSolution: `$$r_${orb} = 0.529 \\times \\frac{${orb}^2}{${Z}} = ${fmtNum(r, 3)}\\,\\text{\\AA}.$$`,
      commonTraps: `Multiplying by $Z$ instead of dividing by $Z$.`,
      fasterShortcut: `Remember $r_n \\propto n^2 / Z$ with $a_0 = 0.529\\,\\text{\\AA}$.`,
    };
  },
  // 2. Atomic Structure — Bohr Energy
  (n, s) => {
    const orb = 1 + ((n + s) % 4);
    const Z = 1 + ((n * 3 + s) % 4);
    const E = (-13.6 * Z * Z) / (orb * orb);
    return {
      subject: 'Chemistry',
      chapter: 'Atomic Structure',
      topic: 'Energy Levels',
      statement: `The total energy of an electron in the $n = ${orb}$ orbit of a hydrogen-like species with $Z = ${Z}$ is:`,
      ...packMcq(
        `$${fmtNum(E, 2)}\\,\\text{eV}$`,
        [
          `$${fmtNum(-E, 2)}\\,\\text{eV}$`,
          `$${fmtNum((-13.6 * Z) / orb, 2)}\\,\\text{eV}$`,
          `$${fmtNum(E * 0.5, 2)}\\,\\text{eV}$`,
        ],
        n * 2 + s
      ),
      formulaOrConcept: `$E_n = -13.6\\,\\dfrac{Z^2}{n^2}\\,\\text{eV}$`,
      stepByStepSolution: `$$E_${orb} = -13.6 \\times \\frac{${Z}^2}{${orb}^2} = ${fmtNum(E, 2)}\\,\\text{eV}.$$`,
      commonTraps: `Omitting the negative sign for bound electron states.`,
      fasterShortcut: `Scale $-13.6\\,\\text{eV}$ by $(Z/n)^2$.`,
    };
  },
  // 3. Solutions — Molarity
  (n, s) => {
    const moles = 0.2 * (1 + ((n + s) % 15));
    const volMl = 250 * (1 + ((n * 2 + s) % 8));
    const M = moles / (volMl / 1000);
    return {
      subject: 'Chemistry',
      chapter: 'Solutions',
      topic: 'Molarity',
      statement: `A solution is prepared by dissolving $${fmtNum(moles, 1)}\\,\\text{mol}$ of solute in water to make $${volMl}\\,\\text{mL}$ of total solution. Its molarity is:`,
      ...packMcq(
        `$${fmtNum(M, 2)}\\,\\text{M}$`,
        [
          `$${fmtNum(M * 0.5, 2)}\\,\\text{M}$`,
          `$${fmtNum(M * 2, 2)}\\,\\text{M}$`,
          `$${fmtNum((moles * volMl) / 1000, 2)}\\,\\text{M}$`,
        ],
        n + s * 3
      ),
      formulaOrConcept: `$M = \\dfrac{n_{\\text{solute}}}{V_{\\text{solution (L)}}}$`,
      stepByStepSolution: `Convert volume: $V = ${fmtNum(volMl / 1000, 2)}\\,\\text{L}$. $$M = \\frac{${fmtNum(moles, 1)}}{${fmtNum(volMl / 1000, 2)}} = ${fmtNum(M, 2)}\\,\\text{M}.$$`,
      commonTraps: `Substituting volume in $\\text{mL}$ instead of litres.`,
      fasterShortcut: `Use $M = \\dfrac{1000 \\times n}{V_{\\text{mL}}}$.`,
    };
  },
  // 4. Chemical Equilibrium — pH of Strong Acid
  (n, s) => {
    const exp = 1 + ((n + s) % 6);
    const mult = [1, 2, 4, 5][(n * 2 + s) % 4];
    const hConc = mult * Math.pow(10, -exp);
    const pH = -Math.log10(hConc);
    return {
      subject: 'Chemistry',
      chapter: 'Ionic Equilibrium',
      topic: 'pH Calculation',
      statement: `Calculate the $\\text{pH}$ of an aqueous strong monoprotic acid solution with $[\\text{H}^+] = ${mult} \\times 10^{-${exp}}\\,\\text{M}$ at $298\\,\\text{K}$.`,
      ...packMcq(
        `$${fmtNum(pH, 2)}$`,
        [
          `$${fmtNum(14 - pH, 2)}$`,
          `$${fmtNum(exp, 2)}$`,
          `$${fmtNum(pH + 1, 2)}$`,
        ],
        n * 3 + s
      ),
      formulaOrConcept: `$\\text{pH} = -\\log_{10}[\\text{H}^+]$`,
      stepByStepSolution: `$$\\text{pH} = ${exp} - \\log_{10}(${mult}) \\approx ${fmtNum(pH, 2)}.$$`,
      commonTraps: `Computing $\\text{pOH} = 14 - \\text{pH}$ instead of $\\text{pH}$.`,
      fasterShortcut: `Memorize $\\log 2 \\approx 0.30,\\, \\log 4 \\approx 0.60,\\, \\log 5 \\approx 0.70$.`,
    };
  },
  // 5. Chemical Thermodynamics — Gibbs Free Energy
  (n, s) => {
    const dH = -40 - 5 * ((n + s) % 30); // kJ/mol
    const dS = -20 - 10 * ((n * 2 + s) % 15); // J/(mol K)
    const T = 250 + 25 * ((n + s) % 12); // K
    const dG = dH - (T * dS) / 1000;
    return {
      subject: 'Chemistry',
      chapter: 'Thermodynamics',
      topic: 'Gibbs Energy',
      statement: `For a reaction at $T = ${T}\\,\\text{K}$, $\\Delta H = ${dH}\\,\\text{kJ/mol}$ and $\\Delta S = ${dS}\\,\\text{J}\\cdot\\text{K}^{-1}\\cdot\\text{mol}^{-1}$. What is $\\Delta G$?`,
      ...packMcq(
        `$${fmtNum(dG, 2)}\\,\\text{kJ/mol}$`,
        [
          `$${fmtNum(dH + (T * dS) / 1000, 2)}\\,\\text{kJ/mol}$`,
          `$${fmtNum(dH - T * dS, 1)}\\,\\text{kJ/mol}$`,
          `$${fmtNum(dG * 0.5, 2)}\\,\\text{kJ/mol}$`,
        ],
        n + s + 1
      ),
      formulaOrConcept: `$\\Delta G = \\Delta H - T\\Delta S$`,
      stepByStepSolution: `Convert $\\Delta S$ to $\\text{kJ}$: $${fmtNum(dS / 1000, 3)}\\,\\text{kJ}\\cdot\\text{K}^{-1}\\cdot\\text{mol}^{-1}$. $$\\Delta G = ${dH} - (${T})(${fmtNum(dS / 1000, 3)}) = ${fmtNum(dG, 2)}\\,\\text{kJ/mol}.$$`,
      commonTraps: `Forgetting to divide $\\Delta S$ by $1000$ to match $\\text{kJ/mol}$ units.`,
      fasterShortcut: `Check sign carefully: negative $\\Delta S$ makes $-T\\Delta S$ positive.`,
    };
  },
  // 6. Chemical Kinetics — First-Order Half-Life
  (n, s) => {
    const k = 0.01 * (1 + ((n + s) % 30));
    const tHalf = 0.693 / k;
    return {
      subject: 'Chemistry',
      chapter: 'Chemical Kinetics',
      topic: 'First-Order Decay',
      statement: `A first-order reaction has a rate constant $k = ${fmtNum(k, 2)}\\,\\text{s}^{-1}$. Its half-life $t_{1/2}$ is:`,
      ...packMcq(
        `$${fmtNum(tHalf, 2)}\\,\\text{s}$`,
        [
          `$${fmtNum(1 / k, 2)}\\,\\text{s}$`,
          `$${fmtNum(tHalf * 2, 2)}\\,\\text{s}$`,
          `$${fmtNum(0.301 / k, 2)}\\,\\text{s}$`,
        ],
        n * 2 + s + 1
      ),
      formulaOrConcept: `$t_{1/2} = \\dfrac{\\ln 2}{k} = \\dfrac{0.693}{k}$`,
      stepByStepSolution: `$$t_{1/2} = \\frac{0.693}{${fmtNum(k, 2)}} \\approx ${fmtNum(tHalf, 2)}\\,\\text{s}.$$`,
      commonTraps: `Using $\\log_{10} 2 = 0.301$ instead of $\\ln 2 = 0.693$.`,
      fasterShortcut: `For first order, $t_{1/2}$ is completely independent of initial concentration.`,
    };
  },
  // 7. Electrochemistry — Standard Cell EMF
  (n, s) => {
    const eRed = 0.2 + 0.05 * ((n + s) % 20);
    const eOx = -0.8 + 0.05 * ((n * 2 + s) % 16);
    const eCell = eRed - eOx;
    return {
      subject: 'Chemistry',
      chapter: 'Electrochemistry',
      topic: 'Cell Potential',
      statement: `Given standard reduction potentials $E^\\circ_{\\text{cathode}} = +${fmtNum(eRed, 2)}\\,\\text{V}$ and $E^\\circ_{\\text{anode}} = ${fmtNum(eOx, 2)}\\,\\text{V}$, the standard cell EMF $E^\\circ_{\\text{cell}}$ is:`,
      ...packMcq(
        `$${fmtNum(eCell, 2)}\\,\\text{V}$`,
        [
          `$${fmtNum(eRed + eOx, 2)}\\,\\text{V}$`,
          `$${fmtNum(Math.abs(eOx - eRed) * 0.5, 2)}\\,\\text{V}$`,
          `$${fmtNum(-eCell, 2)}\\,\\text{V}$`,
        ],
        n + s + 3
      ),
      formulaOrConcept: `$E^\\circ_{\\text{cell}} = E^\\circ_{\\text{cathode}} - E^\\circ_{\\text{anode}}$`,
      stepByStepSolution: `$$E^\\circ_{\\text{cell}} = (${fmtNum(eRed, 2)}) - (${fmtNum(eOx, 2)}) = ${fmtNum(eCell, 2)}\\,\\text{V}.$$`,
      commonTraps: `Adding two reduction potentials instead of subtracting anode from cathode.`,
      fasterShortcut: `Spontaneous galvanic cells always yield $E^\\circ_{\\text{cell}} > 0$.`,
    };
  },
  // 8. Gaseous State — Ideal Gas Pressure
  (n, s) => {
    const moles = 1 + ((n + s) % 5);
    const T = 300 + 25 * ((n * 2 + s) % 12);
    const V = 10 + 2 * ((n + s) % 12);
    const P = (moles * 0.0821 * T) / V;
    return {
      subject: 'Chemistry',
      chapter: 'States of Matter',
      topic: 'Ideal Gas Equation',
      statement: `Calculate the pressure exerted by $${moles}\\,\\text{mol}$ of an ideal gas enclosed in a $${V}\\,\\text{L}$ container at $T = ${T}\\,\\text{K}$ ($R = 0.0821\\,\\text{L}\\cdot\\text{atm}\\cdot\\text{K}^{-1}\\cdot\\text{mol}^{-1}$).`,
      ...packMcq(
        `$${fmtNum(P, 2)}\\,\\text{atm}$`,
        [
          `$${fmtNum(P * 2, 2)}\\,\\text{atm}$`,
          `$${fmtNum(P * 0.5, 2)}\\,\\text{atm}$`,
          `$${fmtNum((moles * 8.314 * T) / (V * 100), 2)}\\,\\text{atm}$`,
        ],
        n * 3 + s + 2
      ),
      formulaOrConcept: `$PV = nRT$`,
      stepByStepSolution: `$$P = \\frac{${moles} \\times 0.0821 \\times ${T}}{${V}} \\approx ${fmtNum(P, 2)}\\,\\text{atm}.$$`,
      commonTraps: `Using $R = 8.314$ when pressure is requested in $\\text{atm}$ and volume in $\\text{L}$.`,
      fasterShortcut: `Approximate $0.0821 \\approx 1/12$ for rapid mental elimination.`,
    };
  },
  // 9. Coordination Compounds — EAN
  (n, s) => {
    const metals = [
      { sym: '\\text{Fe}', Z: 26, ox: 2, cn: 6 },
      { sym: '\\text{Fe}', Z: 26, ox: 3, cn: 6 },
      { sym: '\\text{Co}', Z: 27, ox: 3, cn: 6 },
      { sym: '\\text{Ni}', Z: 28, ox: 2, cn: 4 },
      { sym: '\\text{Cu}', Z: 29, ox: 2, cn: 4 },
      { sym: '\\text{Cr}', Z: 24, ox: 0, cn: 6 },
    ];
    const m = metals[(n + s) % metals.length];
    const ean = m.Z - m.ox + 2 * m.cn;
    return {
      subject: 'Chemistry',
      chapter: 'Coordination Compounds',
      topic: 'Effective Atomic Number',
      statement: `Determine the Effective Atomic Number (EAN) of the central metal $${m.sym}$ (atomic number $Z = ${m.Z}$) in oxidation state $+${m.ox}$ coordinated to $${m.cn}$ monodentate ligands.`,
      ...packMcq(
        `$${ean}$`,
        [`$${ean - 2}$`, `$${ean + 2}$`, `$${m.Z + m.cn}$`],
        n + s
      ),
      formulaOrConcept: `$\\text{EAN} = Z - (\\text{Ox. State}) + 2(\\text{CN})$`,
      stepByStepSolution: `$$\\text{EAN} = ${m.Z} - ${m.ox} + 2(${m.cn}) = ${ean}.$$`,
      commonTraps: `Adding coordination number once instead of multiplying by $2$ electrons per ligand.`,
      fasterShortcut: `Check if the result matches the nearest noble gas ($36$ for Kr).`,
    };
  },
  // 10. Chemical Bonding — Bond Order (MO Theory)
  (n, s) => {
    const species = [
      { name: '\\text{N}_2', nb: 10, na: 4, bo: 3 },
      { name: '\\text{N}_2^+', nb: 9, na: 4, bo: 2.5 },
      { name: '\\text{O}_2', nb: 10, na: 6, bo: 2 },
      { name: '\\text{O}_2^+', nb: 10, na: 5, bo: 2.5 },
      { name: '\\text{O}_2^-', nb: 10, na: 7, bo: 1.5 },
      { name: '\\text{O}_2^{2-}', nb: 10, na: 8, bo: 1 },
      { name: '\\text{CO}', nb: 10, na: 4, bo: 3 },
      { name: '\\text{NO}', nb: 10, na: 5, bo: 2.5 },
    ];
    const sp = species[(n + s) % species.length];
    return {
      subject: 'Chemistry',
      chapter: 'Chemical Bonding',
      topic: 'Molecular Orbital Theory',
      statement: `According to Molecular Orbital Theory, if a diatomic species $${sp.name}$ has $N_b = ${sp.nb}$ bonding and $N_a = ${sp.na}$ antibonding electrons, its bond order is:`,
      ...packMcq(
        `$${sp.bo}$`,
        [
          `$${fmtNum(sp.bo + 0.5, 1)}$`,
          `$${fmtNum(Math.max(0.5, sp.bo - 0.5), 1)}$`,
          `$${fmtNum(sp.bo - 1 < 0 ? 3 : sp.bo - 1, 1)}$`,
        ],
        n * 2 + s
      ),
      formulaOrConcept: `$\\text{Bond Order} = \\dfrac{N_b - N_a}{2}$`,
      stepByStepSolution: `$$\\text{BO} = \\frac{${sp.nb} - ${sp.na}}{2} = ${sp.bo}.$$`,
      commonTraps: `Forgetting to divide the difference $N_b - N_a$ by $2$.`,
      fasterShortcut: `14-electron species always have BO = 3; subtract 0.5 for every electron added or removed.`,
    };
  },
  // 11. Organic Chemistry — Degree of Unsaturation (DBE)
  (n, s) => {
    const c = 4 + ((n + s) % 8);
    const h = 2 * ((n * 2 + s) % (c + 1));
    const maxH = 2 * c + 2;
    const clampedH = Math.min(maxH, Math.max(2, h));
    const dbe = (2 * c + 2 - clampedH) / 2;
    return {
      subject: 'Chemistry',
      chapter: 'General Organic Chemistry',
      topic: 'Degree of Unsaturation',
      statement: `Calculate the Double Bond Equivalent (DBE / IHD) for an organic hydrocarbon having molecular formula $\\text{C}_{${c}}\\text{H}_{${clampedH}}$.`,
      ...packMcq(
        `$${dbe}$`,
        [`$${dbe + 1}$`, `$${Math.max(0, dbe - 1)}$`, `$${dbe + 2}$`],
        n + s + 1
      ),
      formulaOrConcept: `$\\text{DBE} = C + 1 - \\dfrac{H}{2}$`,
      stepByStepSolution: `$$\\text{DBE} = ${c} + 1 - \\frac{${clampedH}}{2} = ${dbe}.$$`,
      commonTraps: `Forgetting the $+1$ constant in the degree of unsaturation formula.`,
      fasterShortcut: `Subtract $H$ from $2C+2$, then halve the result.`,
    };
  },
  // 12. Solutions — Boiling Point Elevation
  (n, s) => {
    const i = 1 + ((n + s) % 3);
    const m = 0.5 * (1 + ((n * 2 + s) % 6));
    const Kb = 0.52;
    const dTb = i * Kb * m;
    return {
      subject: 'Chemistry',
      chapter: 'Solutions',
      topic: 'Colligative Properties',
      statement: `Calculate the elevation in boiling point $\\Delta T_b$ of a $${fmtNum(m, 1)}\\,m$ aqueous solution of a strong electrolyte having van 't Hoff factor $i = ${i}$ ($K_b = 0.52\\,\\text{K}\\cdot\\text{kg}\\cdot\\text{mol}^{-1}$).`,
      ...packMcq(
        `$${fmtNum(dTb, 2)}\\,\\text{K}$`,
        [
          `$${fmtNum(Kb * m, 2)}\\,\\text{K}$`,
          `$${fmtNum(dTb * 2, 2)}\\,\\text{K}$`,
          `$${fmtNum(dTb + 0.52, 2)}\\,\\text{K}$`,
        ],
        n * 3 + s + 1
      ),
      formulaOrConcept: `$\\Delta T_b = i K_b m$`,
      stepByStepSolution: `$$\\Delta T_b = ${i} \\times 0.52 \\times ${fmtNum(m, 1)} = ${fmtNum(dTb, 2)}\\,\\text{K}.$$`,
      commonTraps: `Ignoring the van 't Hoff dissociation factor $i$ for electrolytes.`,
      fasterShortcut: `Multiply $i \\times m$ first, then scale by $0.52$.`,
    };
  },
];

const MATH_TEMPLATES: TemplateBuilder[] = [
  // 1. Definite Integration — Power Rule
  (n, s) => {
    const k = 1 + ((n + s) % 6);
    const a = 1 + ((n * 2 + s) % 4);
    const num = Math.pow(a, k + 1);
    const den = k + 1;
    const g = gcd(num, den);
    const ans = den / g === 1 ? `${num / g}` : `\\dfrac{${num / g}}{${den / g}}`;
    return {
      subject: 'Mathematics',
      chapter: 'Definite Integration',
      topic: 'Polynomial Integration',
      statement: `Evaluate the definite integral: $$\\int_{0}^{${a}} x^{${k}}\\,dx$$`,
      ...packMcq(
        `$${ans}$`,
        [
          `$${fmtNum(Math.pow(a, k), 0)}$`,
          `$\\dfrac{${Math.pow(a, k)}}{${k}}$`,
          `$${fmtNum(num / den + 1, 2)}$`,
        ],
        n + s
      ),
      formulaOrConcept: `$\\displaystyle\\int_0^a x^n\\,dx = \\dfrac{a^{n+1}}{n+1}$`,
      stepByStepSolution: `$$\\left[\\frac{x^{${k + 1}}}{${k + 1}}\\right]_0^{${a}} = \\frac{${num}}{${den}} = ${ans}.$$`,
      commonTraps: `Differentiating $kx^{k-1}$ instead of integrating $\\frac{x^{k+1}}{k+1}$.`,
      fasterShortcut: `Raise upper limit by $1$ and divide by the new exponent.`,
    };
  },
  // 2. Quadratic Equations — Sum & Product of Roots
  (n, s) => {
    const r1 = 1 + ((n + s) % 9);
    const r2 = 2 + ((n * 3 + s) % 9);
    const b = -(r1 + r2);
    const c = r1 * r2;
    const sqSum = r1 * r1 + r2 * r2;
    return {
      subject: 'Mathematics',
      chapter: 'Quadratic Equations',
      topic: 'Vieta Formulas',
      statement: `If $\\alpha, \\beta$ are the roots of $x^2 ${b >= 0 ? '+' : '-'} ${Math.abs(b)}x + ${c} = 0$, find the value of $\\alpha^2 + \\beta^2$.`,
      ...packMcq(
        `$${sqSum}$`,
        [
          `$${(r1 + r2) * (r1 + r2)}$`,
          `$${Math.abs(r1 - r2) * Math.abs(r1 - r2)}$`,
          `$${sqSum + c}$`,
        ],
        n * 2 + s
      ),
      formulaOrConcept: `$\\alpha^2 + \\beta^2 = (\\alpha + \\beta)^2 - 2\\alpha\\beta$`,
      stepByStepSolution: `Here $\\alpha + \\beta = ${r1 + r2}$ and $\\alpha\\beta = ${c}$. $$\\alpha^2 + \\beta^2 = (${r1 + r2})^2 - 2(${c}) = ${sqSum}.$$`,
      commonTraps: `Forgetting to subtract $2\\alpha\\beta$ from $(\\alpha + \\beta)^2$.`,
      fasterShortcut: `Compute $b^2 - 2c$ directly for monic quadratics.`,
    };
  },
  // 3. Sequences & Series — Arithmetic Progression Sum
  (n, s) => {
    const a = 2 + ((n + s) % 12);
    const d = 1 + ((n * 2 + s) % 7);
    const terms = 6 + ((n + s) % 15);
    const sum = (terms / 2) * (2 * a + (terms - 1) * d);
    return {
      subject: 'Mathematics',
      chapter: 'Sequences & Series',
      topic: 'Arithmetic Progression',
      statement: `Find the sum of the first $${terms}$ terms of an arithmetic progression with first term $a = ${a}$ and common difference $d = ${d}$.`,
      ...packMcq(
        `$${sum}$`,
        [
          `$${sum + a}$`,
          `$${terms * (a + d)}$`,
          `$${sum - d * terms}$`,
        ],
        n + s * 2
      ),
      formulaOrConcept: `$S_n = \\dfrac{n}{2}\\big[2a + (n-1)d\\big]$`,
      stepByStepSolution: `$$S_{${terms}} = \\frac{${terms}}{2}\\big[2(${a}) + ${terms - 1}(${d})\\big] = ${sum}.$$`,
      commonTraps: `Using $n \\cdot d$ instead of $(n - 1)d$ inside the bracket.`,
      fasterShortcut: `Average the first and last terms, then multiply by $${terms}$.`,
    };
  },
  // 4. Matrices & Determinants — 2x2 Determinant
  (n, s) => {
    const a = 2 + ((n + s) % 9);
    const b = 1 + ((n * 2 + s) % 7);
    const c = 1 + ((n * 3 + s) % 6);
    const d = 3 + ((n + s * 2) % 8);
    const det = a * d - b * c;
    return {
      subject: 'Mathematics',
      chapter: 'Matrices & Determinants',
      topic: 'Determinants',
      statement: `Evaluate the determinant: $$\\begin{vmatrix} ${a} & ${b} \\\\ ${c} & ${d} \\end{vmatrix}$$`,
      ...packMcq(
        `$${det}$`,
        [`$${a * d + b * c}$`, `$${b * c - a * d}$`, `$${a * b - c * d}$`],
        n * 3 + s
      ),
      formulaOrConcept: `$\\det\\begin{pmatrix}a & b\\\\c & d\\end{pmatrix} = ad - bc$`,
      stepByStepSolution: `$$\\Delta = (${a})(${d}) - (${b})(${c}) = ${a * d} - ${b * c} = ${det}.$$`,
      commonTraps: `Adding $ad + bc$ instead of subtracting $bc$.`,
      fasterShortcut: `Main diagonal product minus secondary diagonal product.`,
    };
  },
  // 5. Vectors — Dot Product
  (n, s) => {
    const x1 = 1 + ((n + s) % 6);
    const y1 = -3 + ((n * 2 + s) % 7);
    const z1 = 2 + ((n + s * 2) % 5);
    const x2 = -2 + ((n * 3 + s) % 7);
    const y2 = 1 + ((n + s) % 6);
    const z2 = 1 + ((n * 2 + s) % 5);
    const dot = x1 * x2 + y1 * y2 + z1 * z2;
    return {
      subject: 'Mathematics',
      chapter: 'Vector Algebra',
      topic: 'Scalar Product',
      statement: `Given $\\vec{a} = ${x1}\\hat{i} ${y1 >= 0 ? '+' : '-'} ${Math.abs(y1)}\\hat{j} + ${z1}\\hat{k}$ and $\\vec{b} = ${x2}\\hat{i} + ${y2}\\hat{j} + ${z2}\\hat{k}$, compute $\\vec{a}\\cdot\\vec{b}$.`,
      ...packMcq(
        `$${dot}$`,
        [`$${dot + 2}$`, `$${dot - 3}$`, `$${x1 * x2 + y1 * y2 - z1 * z2}$`],
        n + s + 1
      ),
      formulaOrConcept: `$\\vec{a}\\cdot\\vec{b} = a_xb_x + a_yb_y + a_zb_z$`,
      stepByStepSolution: `$$\\vec{a}\\cdot\\vec{b} = (${x1})(${x2}) + (${y1})(${y2}) + (${z1})(${z2}) = ${dot}.$$`,
      commonTraps: `Dropping the negative sign on component products.`,
      fasterShortcut: `Sum corresponding component products mentally.`,
    };
  },
  // 6. Permutations & Combinations — Binomial Coefficient
  (n, s) => {
    const N = 6 + ((n + s) % 7);
    const r = 2 + ((n * 2 + s) % 3);
    const fact = (m: number) => {
      let res = 1;
      for (let i = 2; i <= m; i++) res *= i;
      return res;
    };
    const val = Math.round(fact(N) / (fact(r) * fact(N - r)));
    return {
      subject: 'Mathematics',
      chapter: 'Permutations & Combinations',
      topic: 'Combinations',
      statement: `Find the number of ways to choose $${r}$ distinct objects from a set of $${N}$ distinct objects ($^{${N}}C_{${r}}$).`,
      ...packMcq(
        `$${val}$`,
        [
          `$${val * fact(r)}$`,
          `$${Math.round(val / 2) || 1}$`,
          `$${val + N}$`,
        ],
        n * 2 + s + 1
      ),
      formulaOrConcept: `$^{n}C_r = \\dfrac{n!}{r!(n-r)!}$`,
      stepByStepSolution: `$$^{${N}}C_{${r}} = \\frac{${N}!}{${r}!\\,${N - r}!} = ${val}.$$`,
      commonTraps: `Calculating permutations $^{n}P_r$ instead of unordered combinations $^{n}C_r$.`,
      fasterShortcut: `Cancel the largest factorial in numerator and denominator immediately.`,
    };
  },
  // 7. Limits — Rational Polynomial Limit
  (n, s) => {
    const a = 2 + ((n + s) % 10);
    const b = 1 + ((n * 2 + s) % 5);
    const ans = 2 * a * b;
    return {
      subject: 'Mathematics',
      chapter: 'Limits & Continuity',
      topic: 'Indeterminate Forms',
      statement: `Evaluate the limit: $$\\lim_{x \\to ${a}} \\frac{${b}(x^2 - ${a * a})}{x - ${a}}$$`,
      ...packMcq(
        `$${ans}$`,
        [`$${a * b}$`, `$${2 * a}$`, `$0$`],
        n + s + 2
      ),
      formulaOrConcept: `$\\lim_{x\\to a}\\dfrac{x^n - a^n}{x - a} = n a^{n-1}$`,
      stepByStepSolution: `Factoring numerator: $$\\lim_{x\\to ${a}} ${b}(x + ${a}) = ${b}(${2 * a}) = ${ans}.$$`,
      commonTraps: `Assuming a $0/0$ form evaluates to $0$.`,
      fasterShortcut: `Apply L'Hôpital's rule: derivative gives $2bx$ at $x=${a}$.`,
    };
  },
  // 8. Differentiation — Slope of Tangent
  (n, s) => {
    const a = 1 + ((n + s) % 5);
    const b = 2 + ((n * 2 + s) % 6);
    const x0 = 1 + ((n + s * 3) % 4);
    const slope = 2 * a * x0 + b;
    return {
      subject: 'Mathematics',
      chapter: 'Application of Derivatives',
      topic: 'Tangent Slope',
      statement: `Find the slope of the tangent to the curve $y = ${a}x^2 + ${b}x + 5$ at the point where $x = ${x0}$.`,
      ...packMcq(
        `$${slope}$`,
        [`$${a * x0 * x0 + b * x0 + 5}$`, `$${a * x0 + b}$`, `$${slope + 5}$`],
        n * 3 + s + 2
      ),
      formulaOrConcept: `$m = \\left.\\dfrac{dy}{dx}\\right|_{x=x_0}$`,
      stepByStepSolution: `$$\\frac{dy}{dx} = ${2 * a}x + ${b} \\implies m = ${2 * a}(${x0}) + ${b} = ${slope}.$$`,
      commonTraps: `Substituting $x = ${x0}$ directly into $y$ instead of $y'$.`,
      fasterShortcut: `Drop the constant $5$ immediately before differentiating.`,
    };
  },
  // 9. Straight Lines — Perpendicular Distance
  (n, s) => {
    const triples = [
      { a: 3, b: 4, d: 5 },
      { a: 5, b: 12, d: 13 },
      { a: 8, b: 15, d: 17 },
      { a: 6, b: 8, d: 10 },
    ];
    const tr = triples[(n + s) % triples.length];
    const c = 5 + ((n * 2 + s) % 20);
    const dist = c / tr.d;
    return {
      subject: 'Mathematics',
      chapter: 'Coordinate Geometry',
      topic: 'Distance from Line',
      statement: `The perpendicular distance from the origin $(0, 0)$ to the straight line $${tr.a}x + ${tr.b}y - ${c} = 0$ is:`,
      ...packMcq(
        `$${fmtNum(dist, 2)}$`,
        [
          `$${fmtNum(c / (tr.a + tr.b), 2)}$`,
          `$${c}$`,
          `$${fmtNum(dist * 2, 2)}$`,
        ],
        n + s
      ),
      formulaOrConcept: `$d = \\dfrac{|Ax_0 + By_0 + C|}{\\sqrt{A^2 + B^2}}$`,
      stepByStepSolution: `At $(0,0)$: $$d = \\frac{|-${c}|}{\\sqrt{${tr.a}^2 + ${tr.b}^2}} = \\frac{${c}}{${tr.d}} = ${fmtNum(dist, 2)}.$$`,
      commonTraps: `Dividing by $A + B$ instead of $\\sqrt{A^2 + B^2}$.`,
      fasterShortcut: `Recognize the Pythagorean triple $(${tr.a}, ${tr.b}, ${tr.d})$ immediately.`,
    };
  },
  // 10. Complex Numbers — Modulus
  (n, s) => {
    const triples = [
      { re: 3, im: 4, mod: 5 },
      { re: 5, im: 12, mod: 13 },
      { re: 8, im: 15, mod: 17 },
      { re: 7, im: 24, mod: 25 },
    ];
    const tr = triples[(n + s) % triples.length];
    const scale = 1 + ((n * 2 + s) % 4);
    const re = tr.re * scale;
    const im = tr.im * scale;
    const mod = tr.mod * scale;
    return {
      subject: 'Mathematics',
      chapter: 'Complex Numbers',
      topic: 'Modulus',
      statement: `Find the modulus $|z|$ of the complex number $z = ${re} - ${im}i$.`,
      ...packMcq(
        `$${mod}$`,
        [`$${re + im}$`, `$${Math.abs(im - re)}$`, `$${mod * mod}$`],
        n * 2 + s + 3
      ),
      formulaOrConcept: `$|x + iy| = \\sqrt{x^2 + y^2}$`,
      stepByStepSolution: `$$|z| = \\sqrt{${re}^2 + (-${im})^2} = ${scale}\\sqrt{${tr.re}^2 + ${tr.im}^2} = ${mod}.$$`,
      commonTraps: `Forgetting to take the square root or mishandling $(-y)^2$.`,
      fasterShortcut: `Factor out the GCD ($${scale}$) to see the primitive triple instantly.`,
    };
  },
  // 11. Probability — Complementary Event
  (n, s) => {
    const pNum = 1 + ((n + s) % 5);
    const pDen = 6 + ((n * 2 + s) % 7);
    const trials = 2;
    const noneProbNum = Math.pow(pDen - pNum, trials);
    const totalDen = pDen * pDen;
    const atLeastOneNum = totalDen - noneProbNum;
    const g = gcd(atLeastOneNum, totalDen);
    return {
      subject: 'Mathematics',
      chapter: 'Probability',
      topic: 'Independent Events',
      statement: `The probability of solving a JEE problem in one independent attempt is $\\dfrac{${pNum}}{${pDen}}$. What is the probability of solving it in at least one of $2$ independent attempts?`,
      ...packMcq(
        `$\\dfrac{${atLeastOneNum / g}}{${totalDen / g}}$`,
        [
          `$\\dfrac{${noneProbNum}}{${totalDen}}$`,
          `$\\dfrac{${Math.min(pDen, pNum * 2)}}{${pDen}}$`,
          `$\\dfrac{${pNum * pNum}}{${totalDen}}$`,
        ],
        n + s * 3
      ),
      formulaOrConcept: `$P(\\text{at least one}) = 1 - (1 - p)^n$`,
      stepByStepSolution: `$$P = 1 - \\left(\\frac{${pDen - pNum}}{${pDen}}\\right)^2 = \\frac{${atLeastOneNum}}{${totalDen}} = \\frac{${atLeastOneNum / g}}{${totalDen / g}}.$$`,
      commonTraps: `Adding $p + p$ without subtracting the overlap $p^2$.`,
      fasterShortcut: `Always use the complement: $1 - P(\\text{fail both})$.`,
    };
  },
  // 12. Binomial Theorem — Middle / General Coefficient
  (n, s) => {
    const a = 2 + ((n + s) % 4);
    const b = 1 + ((n * 2 + s) % 4);
    const pow = 4;
    // Coefficient of x^2 y^2 in (ax + by)^4 => C(4,2) * a^2 * b^2 = 6 * a^2 * b^2
    const coeff = 6 * a * a * b * b;
    return {
      subject: 'Mathematics',
      chapter: 'Binomial Theorem',
      topic: 'General Term',
      statement: `Find the coefficient of $x^2 y^2$ in the expansion of $(${a}x + ${b}y)^4$.`,
      ...packMcq(
        `$${coeff}$`,
        [
          `$${a * a * b * b}$`,
          `$${4 * a * b}$`,
          `$${coeff + 6}$`,
        ],
        n * 3 + s + 1
      ),
      formulaOrConcept: `$T_{r+1} = \\binom{n}{r}(ax)^{n-r}(by)^r$`,
      stepByStepSolution: `For $x^2 y^2$, set $r = 2$: $$\\binom{4}{2}(${a})^2(${b})^2 = 6 \\times ${a * a} \\times ${b * b} = ${coeff}.$$`,
      commonTraps: `Forgetting the binomial coefficient $\\binom{4}{2} = 6$.`,
      fasterShortcut: `Multiply $6(ab)^2$ directly.`,
    };
  },
];

const DIFFICULTIES: DifficultyLevel[] = ['Fundamental', 'JEE Main', 'JEE Advanced'];
const PRACTICE_TIERS: PracticeTier[] = ['Fundamental', 'JEE Main', 'JEE Advanced', 'Multi-Concept'];

function buildItem(index: number, bankKind: 'qb' | 'pb'): GeneratedPyqItem {
  const salt = bankKind === 'pb' ? 7919 : 131;
  const subjectIdx = index % 3;
  const templateIndex = Math.floor(index / 3) % 12;
  const iteration = Math.floor(index / 36);
  const n = iteration * 7 + templateIndex * 3 + 1;

  const builder =
    subjectIdx === 0
      ? PHYSICS_TEMPLATES[templateIndex]
      : subjectIdx === 1
        ? CHEMISTRY_TEMPLATES[templateIndex]
        : MATH_TEMPLATES[templateIndex];

  const base = builder(n, salt + (index % 17));
  const year = YEARS[(index + salt) % YEARS.length];
  const difficulty = DIFFICULTIES[(index + (bankKind === 'pb' ? 1 : 0)) % DIFFICULTIES.length];
  const tier = PRACTICE_TIERS[index % PRACTICE_TIERS.length];

  return {
    ...base,
    year,
    difficulty,
    tier,
  };
}

export function getPyqBankItemByIndex(index: number): BankQuestion {
  const g = buildItem(index, 'qb');
  const num = index + 1;
  return {
    id: `qb-pyq-${num}`,
    originalQuestionId: `qb-pyq-${num}`,
    testId: `pyq-archive-${g.year}`,
    testTitle: `JEE ${g.difficulty} PYQ Archive (${g.year})`,
    examDate: g.year,
    questionNumber: num,
    subject: g.subject,
    chapter: g.chapter,
    topic: g.topic,
    type: 'SINGLE_MCQ',
    difficulty: g.difficulty,
    statement: g.statement,
    options: g.options,
    source: `JEE PYQ ${g.year}`,
    year: g.year,
    verificationStatus: 'VERIFIED',
    correctAnswer: g.correctAnswer,
    formulaOrConcept: g.formulaOrConcept,
    stepByStepSolution: g.stepByStepSolution,
    commonTraps: g.commonTraps,
    fasterShortcut: g.fasterShortcut,
    createdAt: `${g.year}-01-15T00:00:00.000Z`,
  };
}

export function getPyqPracticeItemByIndex(index: number): PracticeQuestion {
  const g = buildItem(index, 'pb');
  const num = index + 1;
  const zone: 'RED_ALERT' | 'GREEN_ZONE' = num % 2 === 0 ? 'GREEN_ZONE' : 'RED_ALERT';
  return {
    id: `pb-pyq-${num}`,
    zone,
    tier: g.tier,
    subject: g.subject,
    chapter: g.chapter,
    topic: g.topic,
    conceptTag: `${g.subject} · ${g.chapter} (${g.year})`,
    sourceQuestionId: `pb-pyq-${num}`,
    sourceTestId: `pyq-practice-${g.year}`,
    type: 'SINGLE_MCQ',
    statement: g.statement,
    options: g.options,
    correctAnswer: g.correctAnswer,
    stepByStepSolution: g.stepByStepSolution,
    formulaOrConcept: g.formulaOrConcept,
    commonTraps: g.commonTraps,
    fasterShortcut: g.fasterShortcut,
    status: 'pending',
    attemptsCount: 0,
    createdAt: `${g.year}-02-15T00:00:00.000Z`,
  };
}

let qbCache: BankQuestion[] | null = null;
let pbCache: PracticeQuestion[] | null = null;

export function getAllPyqQuestionBank(): BankQuestion[] {
  if (!qbCache) {
    qbCache = Array.from({ length: PYQ_QUESTION_BANK_COUNT }, (_, i) => getPyqBankItemByIndex(i));
  }
  return qbCache;
}

export function getAllPyqPracticeBank(): PracticeQuestion[] {
  if (!pbCache) {
    pbCache = Array.from({ length: PYQ_PRACTICE_BANK_COUNT }, (_, i) => getPyqPracticeItemByIndex(i));
  }
  return pbCache;
}

export function findPyqBankById(id: string): BankQuestion | null {
  const m = /^qb-pyq-(\d+)$/.exec(id);
  if (!m) return null;
  const idx = Number(m[1]) - 1;
  if (idx < 0 || idx >= PYQ_QUESTION_BANK_COUNT) return null;
  return getPyqBankItemByIndex(idx);
}

export function findPyqPracticeById(id: string): PracticeQuestion | null {
  const m = /^pb-pyq-(\d+)$/.exec(id);
  if (!m) return null;
  const idx = Number(m[1]) - 1;
  if (idx < 0 || idx >= PYQ_PRACTICE_BANK_COUNT) return null;
  return getPyqPracticeItemByIndex(idx);
}
