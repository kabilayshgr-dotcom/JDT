import React, { useMemo, useState } from 'react';
import {
  Atom,
  BarChart3,
  Download,
  FlaskConical,
  Search,
  Sigma,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { Subject } from '../shared/jdtTypes';
import { WeightageTrendChart } from './WeightageTrendChart';

interface ChapterWeightage {
  subject: Subject;
  branch?: 'Physical' | 'Organic' | 'Inorganic';
  chapter: string;
  weightagePct: number;
  avgQuestions: string;
  priority: 'High' | 'Medium' | 'Low';
  keyTopics: string;
  classLevel: '11th' | '12th' | '11th & 12th';
}

const CHAPTER_WEIGHTAGE_DATA: ChapterWeightage[] = [
  // PHYSICS — Complete 20 NTA JEE Main Units
  { subject: 'Physics', chapter: 'Ray & Wave Optics', weightagePct: 10.2, avgQuestions: '2–3', priority: 'High', keyTopics: 'Mirrors, lenses, prisms, YDSE, diffraction, polarization', classLevel: '12th' },
  { subject: 'Physics', chapter: 'Electrostatics & Capacitance', weightagePct: 8.5, avgQuestions: '2–3', priority: 'High', keyTopics: 'Gauss law, electric dipole, potential, capacitors, dielectrics', classLevel: '12th' },
  { subject: 'Physics', chapter: 'Properties of Solids & Liquids', weightagePct: 8.2, avgQuestions: '2', priority: 'High', keyTopics: 'Elasticity, Bernoulli, viscosity, surface tension, thermal expansion', classLevel: '11th' },
  { subject: 'Physics', chapter: 'Magnetic Effects of Current & Magnetism', weightagePct: 6.3, avgQuestions: '1–2', priority: 'High', keyTopics: 'Biot-Savart, Ampere law, Lorentz force, galvanometer, earth magnetism', classLevel: '12th' },
  { subject: 'Physics', chapter: 'Current Electricity', weightagePct: 6.0, avgQuestions: '1–2', priority: 'High', keyTopics: 'Kirchhoff laws, RC/bridge circuits, cells, meter bridge, drift speed', classLevel: '12th' },
  { subject: 'Physics', chapter: 'EMI & Alternating Currents', weightagePct: 5.6, avgQuestions: '1–2', priority: 'High', keyTopics: 'Faraday & Lenz law, motional EMF, LCR resonance, transformers', classLevel: '12th' },
  { subject: 'Physics', chapter: 'Kinematics', weightagePct: 5.4, avgQuestions: '1–2', priority: 'High', keyTopics: '1D/2D motion, graphs, projectile motion, relative velocity', classLevel: '11th' },
  { subject: 'Physics', chapter: 'Rotational Motion', weightagePct: 5.4, avgQuestions: '1–2', priority: 'High', keyTopics: 'Moment of inertia, torque, rolling motion, angular momentum', classLevel: '11th' },
  { subject: 'Physics', chapter: 'Atoms & Nuclei', weightagePct: 5.4, avgQuestions: '1–2', priority: 'High', keyTopics: 'Bohr model, hydrogen spectrum, binding energy, fission & fusion', classLevel: '12th' },
  { subject: 'Physics', chapter: 'Oscillations & Waves (SHM)', weightagePct: 5.0, avgQuestions: '1–2', priority: 'Medium', keyTopics: 'Pendulum, springs, energy in SHM, standing waves, organ pipes, beats', classLevel: '11th' },
  { subject: 'Physics', chapter: 'Units, Dimensions & Errors', weightagePct: 4.8, avgQuestions: '1', priority: 'Medium', keyTopics: 'Dimensional analysis, significant figures, screw gauge, vernier', classLevel: '11th' },
  { subject: 'Physics', chapter: 'Thermodynamics', weightagePct: 3.8, avgQuestions: '1', priority: 'Medium', keyTopics: 'First/second law, cyclic processes, Carnot engine, PV graphs', classLevel: '11th' },
  { subject: 'Physics', chapter: 'Dual Nature of Matter & Radiation', weightagePct: 3.8, avgQuestions: '1', priority: 'High', keyTopics: 'Photoelectric effect, Einstein equation, de Broglie wavelength', classLevel: '12th' },
  { subject: 'Physics', chapter: 'Electronic Devices (Semiconductors)', weightagePct: 3.8, avgQuestions: '1', priority: 'Medium', keyTopics: 'PN diode, Zener regulator, rectifiers, logic gates', classLevel: '12th' },
  { subject: 'Physics', chapter: 'Work, Energy & Power', weightagePct: 3.7, avgQuestions: '1', priority: 'High', keyTopics: 'Work-energy theorem, conservative forces, vertical circle, collisions', classLevel: '11th' },
  { subject: 'Physics', chapter: 'Laws of Motion & Friction', weightagePct: 3.6, avgQuestions: '1', priority: 'High', keyTopics: 'Newton laws, pulleys, pseudo force, static/kinetic friction, banking', classLevel: '11th' },
  { subject: 'Physics', chapter: 'Kinetic Theory of Gases', weightagePct: 3.1, avgQuestions: '1', priority: 'Medium', keyTopics: 'RMS/average speed, degrees of freedom, equipartition, Cp/Cv', classLevel: '11th' },
  { subject: 'Physics', chapter: 'Gravitation', weightagePct: 3.0, avgQuestions: '0–1', priority: 'Medium', keyTopics: 'Kepler laws, escape/orbital velocity, gravitational potential, satellites', classLevel: '11th' },
  { subject: 'Physics', chapter: 'Electromagnetic Waves', weightagePct: 2.7, avgQuestions: '0–1', priority: 'Low', keyTopics: 'Displacement current, EM spectrum, intensity & radiation pressure', classLevel: '12th' },
  { subject: 'Physics', chapter: 'Experimental Skills (Practical Physics)', weightagePct: 1.6, avgQuestions: '0–1', priority: 'Low', keyTopics: 'Focal length experiments, resistivity, Young modulus, pendulum lab', classLevel: '11th & 12th' },

  // CHEMISTRY — Complete 20 NTA JEE Main Units (Physical, Organic, Inorganic)
  { subject: 'Chemistry', branch: 'Organic', chapter: 'Organic Compounds Containing Oxygen', weightagePct: 8.0, avgQuestions: '2', priority: 'High', keyTopics: 'Alcohols, phenols, ethers, aldehydes, ketones, carboxylic acids', classLevel: '12th' },
  { subject: 'Chemistry', branch: 'Inorganic', chapter: 'Coordination Compounds', weightagePct: 7.5, avgQuestions: '1–2', priority: 'High', keyTopics: 'CFT, VBT, isomerism, spectrochemical series, magnetic moment', classLevel: '12th' },
  { subject: 'Chemistry', branch: 'Physical', chapter: 'Electrochemistry & Redox Reactions', weightagePct: 6.4, avgQuestions: '1–2', priority: 'High', keyTopics: 'Nernst equation, conductance, Kohlrausch law, Faraday laws', classLevel: '12th' },
  { subject: 'Chemistry', branch: 'Organic', chapter: 'Hydrocarbons', weightagePct: 6.2, avgQuestions: '1–2', priority: 'High', keyTopics: 'Alkanes, alkenes, alkynes, aromaticity, EAS reactions', classLevel: '11th' },
  { subject: 'Chemistry', branch: 'Inorganic', chapter: 'p-Block Elements (Groups 13–18)', weightagePct: 5.9, avgQuestions: '1–2', priority: 'High', keyTopics: 'Oxoacids, trends, inert pair effect, halides, oxides', classLevel: '11th & 12th' },
  { subject: 'Chemistry', branch: 'Inorganic', chapter: 'Chemical Bonding & Molecular Structure', weightagePct: 5.7, avgQuestions: '1–2', priority: 'High', keyTopics: 'VSEPR, hybridization, MOT, bond order, dipole moment, H-bonding', classLevel: '11th' },
  { subject: 'Chemistry', branch: 'Organic', chapter: 'General Organic Chemistry (GOC)', weightagePct: 5.7, avgQuestions: '1–2', priority: 'High', keyTopics: 'Inductive, resonance, hyperconjugation, acidity/basicity, isomerism', classLevel: '11th' },
  { subject: 'Chemistry', branch: 'Physical', chapter: 'Solutions & Colligative Properties', weightagePct: 5.4, avgQuestions: '1', priority: 'High', keyTopics: 'Raoult law, van ’t Hoff factor, elevation/depression, osmotic pressure', classLevel: '12th' },
  { subject: 'Chemistry', branch: 'Physical', chapter: 'Atomic Structure', weightagePct: 5.2, avgQuestions: '1', priority: 'Medium', keyTopics: 'Quantum numbers, Bohr model, orbitals, Heisenberg, photoelectric', classLevel: '11th' },
  { subject: 'Chemistry', branch: 'Inorganic', chapter: 'd- and f-Block Elements', weightagePct: 5.1, avgQuestions: '1', priority: 'Medium', keyTopics: 'KMnO4, K2Cr2O7, oxidation states, lanthanoid contraction, color', classLevel: '12th' },
  { subject: 'Chemistry', branch: 'Physical', chapter: 'Some Basic Concepts (Mole Concept)', weightagePct: 5.0, avgQuestions: '1', priority: 'Medium', keyTopics: 'Stoichiometry, limiting reagent, molarity, empirical formula', classLevel: '11th' },
  { subject: 'Chemistry', branch: 'Physical', chapter: 'Chemical Thermodynamics', weightagePct: 4.8, avgQuestions: '1', priority: 'High', keyTopics: 'Enthalpy, Hess law, entropy, Gibbs energy, spontaneity', classLevel: '11th' },
  { subject: 'Chemistry', branch: 'Physical', chapter: 'Equilibrium (Chemical & Ionic)', weightagePct: 4.8, avgQuestions: '1', priority: 'High', keyTopics: 'Kp/Kc, Le Chatelier, pH, buffers, solubility product (Ksp)', classLevel: '11th' },
  { subject: 'Chemistry', branch: 'Organic', chapter: 'Organic Compounds Containing Nitrogen (Amines)', weightagePct: 4.5, avgQuestions: '1', priority: 'Medium', keyTopics: 'Amines basicity, Gabriel phthalimide, diazonium salts, coupling', classLevel: '12th' },
  { subject: 'Chemistry', branch: 'Physical', chapter: 'Chemical Kinetics', weightagePct: 4.4, avgQuestions: '1', priority: 'Medium', keyTopics: 'Order/molecularity, first-order half-life, Arrhenius equation', classLevel: '12th' },
  { subject: 'Chemistry', branch: 'Organic', chapter: 'Purification & Characterization of Organics', weightagePct: 3.6, avgQuestions: '0–1', priority: 'Low', keyTopics: 'Lassaigne test, chromatography, distillation, Kjeldahl/Dumas', classLevel: '11th' },
  { subject: 'Chemistry', branch: 'Inorganic', chapter: 'Classification of Elements & Periodicity', weightagePct: 3.5, avgQuestions: '0–1', priority: 'Medium', keyTopics: 'Ionization enthalpy, electron gain enthalpy, atomic radius, electronegativity', classLevel: '11th' },
  { subject: 'Chemistry', branch: 'Organic', chapter: 'Biomolecules', weightagePct: 3.2, avgQuestions: '0–1', priority: 'Medium', keyTopics: 'Carbohydrates, amino acids, proteins, nucleic acids, vitamins', classLevel: '12th' },
  { subject: 'Chemistry', branch: 'Organic', chapter: 'Haloalkanes & Haloarenes', weightagePct: 2.4, avgQuestions: '0–1', priority: 'Low', keyTopics: 'SN1/SN2, E1/E2 mechanisms, Grignard reagents, aryl halides', classLevel: '12th' },
  { subject: 'Chemistry', branch: 'Inorganic', chapter: 'Principles of Practical Chemistry', weightagePct: 2.0, avgQuestions: '0–1', priority: 'Low', keyTopics: 'Salt analysis, cations/anions confirmatory tests, volumetric titrations', classLevel: '11th & 12th' },

  // MATHEMATICS — Complete 14 NTA JEE Main Units
  { subject: 'Mathematics', chapter: 'Matrices & Determinants', weightagePct: 9.2, avgQuestions: '2', priority: 'High', keyTopics: 'Inverse, adjoint, Cramer rule, consistency of linear equations', classLevel: '12th' },
  { subject: 'Mathematics', chapter: 'Vector Algebra & 3D Geometry', weightagePct: 12.0, avgQuestions: '3', priority: 'High', keyTopics: 'Dot/cross product, STP, skew lines shortest distance, line-plane angles', classLevel: '12th' },
  { subject: 'Mathematics', chapter: 'Integral Calculus & Area', weightagePct: 10.8, avgQuestions: '2–3', priority: 'High', keyTopics: 'Definite integrals, King property, Newton-Leibniz, bounded area', classLevel: '12th' },
  { subject: 'Mathematics', chapter: 'Sequences & Series', weightagePct: 8.0, avgQuestions: '2', priority: 'High', keyTopics: 'AP, GP, AM-GM inequality, telescoping sums, sigma notation', classLevel: '11th' },
  { subject: 'Mathematics', chapter: 'Differential Equations', weightagePct: 7.2, avgQuestions: '1–2', priority: 'High', keyTopics: 'Linear DE, integrating factor, variable separable, homogeneous DE', classLevel: '12th' },
  { subject: 'Mathematics', chapter: 'Limits, Continuity & Differentiability', weightagePct: 7.5, avgQuestions: '2', priority: 'High', keyTopics: 'L’Hopital, Taylor expansion, piecewise continuity, differentiability', classLevel: '12th' },
  { subject: 'Mathematics', chapter: 'Conic Sections (Parabola, Ellipse, Hyperbola)', weightagePct: 7.6, avgQuestions: '1–2', priority: 'High', keyTopics: 'Focus-directrix, eccentricity, focal chords, tangents & normals', classLevel: '11th' },
  { subject: 'Mathematics', chapter: 'Straight Lines & Circles', weightagePct: 6.4, avgQuestions: '1–2', priority: 'High', keyTopics: 'Image/foot of perpendicular, family of circles, radical axis, chords', classLevel: '11th' },
  { subject: 'Mathematics', chapter: 'Permutations, Combinations & Binomial Theorem', weightagePct: 6.8, avgQuestions: '1–2', priority: 'High', keyTopics: 'General term, remainder problems, arrangement & distribution rules', classLevel: '11th' },
  { subject: 'Mathematics', chapter: 'Sets, Relations & Functions', weightagePct: 6.0, avgQuestions: '1–2', priority: 'Medium', keyTopics: 'Domain/range, injective/surjective, equivalence relations, functional eq.', classLevel: '11th & 12th' },
  { subject: 'Mathematics', chapter: 'Probability & Statistics', weightagePct: 6.2, avgQuestions: '1–2', priority: 'High', keyTopics: 'Bayes theorem, conditional probability, mean, variance, standard dev.', classLevel: '11th & 12th' },
  { subject: 'Mathematics', chapter: 'Application of Derivatives (AOD)', weightagePct: 4.8, avgQuestions: '1', priority: 'Medium', keyTopics: 'Monotonicity, maxima/minima, rate measure, Rolle/LMVT', classLevel: '12th' },
  { subject: 'Mathematics', chapter: 'Complex Numbers & Quadratic Equations', weightagePct: 4.5, avgQuestions: '1', priority: 'Medium', keyTopics: 'Roots, Vieta formulas, Argand plane, modulus, cube roots of unity', classLevel: '11th' },
  { subject: 'Mathematics', chapter: 'Trigonometry & Inverse Trig Functions', weightagePct: 3.0, avgQuestions: '0–1', priority: 'Low', keyTopics: 'Identities, trigonometric equations, principal values of ITF', classLevel: '11th & 12th' },
];

interface WeightageAnalysisViewProps {
  isDark?: boolean;
}

export const WeightageAnalysisView: React.FC<WeightageAnalysisViewProps> = ({ isDark }) => {
  const [subject, setSubject] = useState<'ALL' | Subject>('ALL');
  const [priority, setPriority] = useState<'ALL' | 'High' | 'Medium' | 'Low'>('ALL');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'weightage' | 'chapter'>('weightage');
  const [selectedChapter, setSelectedChapter] = useState<ChapterWeightage | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CHAPTER_WEIGHTAGE_DATA.filter((item) => {
      if (subject !== 'ALL' && item.subject !== subject) return false;
      if (priority !== 'ALL' && item.priority !== priority) return false;
      if (q && !`${item.chapter} ${item.keyTopics} ${item.branch || ''} ${item.subject}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    }).sort((a, b) =>
      sortBy === 'weightage'
        ? b.weightagePct - a.weightagePct
        : a.chapter.localeCompare(b.chapter)
    );
  }, [subject, priority, search, sortBy]);

  const maxWeight = useMemo(
    () => Math.max(12, ...filtered.map((f) => f.weightagePct)),
    [filtered]
  );

  const highCount = filtered.filter((f) => f.priority === 'High').length;
  const physicsCount = CHAPTER_WEIGHTAGE_DATA.filter((f) => f.subject === 'Physics').length;
  const chemistryCount = CHAPTER_WEIGHTAGE_DATA.filter((f) => f.subject === 'Chemistry').length;
  const mathCount = CHAPTER_WEIGHTAGE_DATA.filter((f) => f.subject === 'Mathematics').length;

  const exportCsv = () => {
    const header = ['Subject', 'Branch', 'Chapter', 'Weightage %', 'Avg Questions/Shift', 'Priority', 'Class', 'Key Focus Topics'];
    const rows = filtered.map((r) => [
      r.subject,
      r.branch || '—',
      r.chapter,
      `${r.weightagePct}%`,
      r.avgQuestions,
      r.priority,
      r.classLevel,
      r.keyTopics,
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'JEE-Main-Chapter-Weightage-Analysis.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const subjectBarClass = (subj: Subject) =>
    subj === 'Physics'
      ? 'from-sky-500 to-cyan-400'
      : subj === 'Chemistry'
        ? 'from-emerald-500 to-teal-400'
        : 'from-violet-500 to-fuchsia-400';

  const priorityClass = (p: 'High' | 'Medium' | 'Low') =>
    p === 'High'
      ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-500/40'
      : p === 'Medium'
        ? 'bg-sky-100 dark:bg-sky-950/80 text-sky-800 dark:text-cyan-200 border-sky-300 dark:border-cyan-500/40'
        : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-600';

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="jdt-glass rounded-3xl p-6 border-2 border-cyan-300/80 dark:border-cyan-400/50 jdt-glow-sky space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="jdt-block-title jdt-text-glow text-xl sm:text-2xl text-slate-900 dark:text-white flex items-center gap-2.5">
              <BarChart3 className="w-6 h-6 text-cyan-500 shrink-0" />
              <span>JEE Main Chapter Weightage Analysis</span>
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1 max-w-3xl">
              Complete NTA JEE Main syllabus coverage across Physics ({physicsCount}), Chemistry ({chemistryCount}), and Mathematics ({mathCount}) based on recent exam shifts (up to 2026).
            </p>
          </div>
          <button
            type="button"
            onClick={exportCsv}
            className="jdt-block-btn jdt-glow-emerald inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-sm"
          >
            <Download className="w-4 h-4" />
            Export Weightage CSV
          </button>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-sky-50/90 dark:bg-sky-950/60 border border-sky-200 dark:border-cyan-500/35 p-4">
            <div className="text-xs text-sky-700 dark:text-cyan-300 font-medium">Total Syllabus Units</div>
            <div className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white mt-0.5">
              {CHAPTER_WEIGHTAGE_DATA.length}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">All 3 subjects included</div>
          </div>
          <div className="rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-500/35 p-4">
            <div className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">High-Priority Chapters</div>
            <div className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white mt-0.5">
              {highCount}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Highest exam ROI</div>
          </div>
          <div className="rounded-2xl bg-violet-50/90 dark:bg-violet-950/60 border border-violet-200 dark:border-violet-500/35 p-4">
            <div className="text-xs text-violet-700 dark:text-violet-300 font-medium">Physics / Chem / Math</div>
            <div className="font-mono-tabular text-xl font-semibold text-slate-900 dark:text-white mt-1">
              {physicsCount} / {chemistryCount} / {mathCount}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Zero missing lessons</div>
          </div>
          <div className="rounded-2xl bg-amber-50/90 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-500/35 p-4">
            <div className="text-xs text-amber-700 dark:text-amber-300 font-medium">Focus Strategy</div>
            <div className="text-base font-semibold text-slate-900 dark:text-white mt-1 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-500" />
              Top 15 = ~65%
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Estimated shift share</div>
          </div>
        </div>

        {/* Subject Tabs */}
        <div className="flex flex-wrap gap-2">
          {([
            { id: 'ALL', label: `All Chapters (${CHAPTER_WEIGHTAGE_DATA.length})`, icon: BarChart3, active: 'from-cyan-500 to-violet-500' },
            { id: 'Physics', label: `Physics (${physicsCount})`, icon: Atom, active: 'from-sky-500 to-cyan-500' },
            { id: 'Chemistry', label: `Chemistry (${chemistryCount})`, icon: FlaskConical, active: 'from-emerald-500 to-teal-500' },
            { id: 'Mathematics', label: `Mathematics (${mathCount})`, icon: Sigma, active: 'from-violet-500 to-fuchsia-500' },
          ] as const).map((tab) => {
            const Icon = tab.icon;
            const isActive = subject === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubject(tab.id)}
                className={`jdt-block-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm border transition ${
                  isActive
                    ? `bg-gradient-to-r ${tab.active} text-white border-transparent jdt-glow-sky`
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Search, Priority & Sort */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative jdt-glow-input rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <Search className="w-4 h-4 text-cyan-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search chapter or topic (e.g., Optics, Coordination, Vectors)..."
              className="w-full pl-10 pr-3 py-2.5 bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
            />
          </div>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as 'ALL' | 'High' | 'Medium' | 'Low')}
            className="md:col-span-3 px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
          >
            <option value="ALL">All Priorities</option>
            <option value="High">High Priority</option>
            <option value="Medium">Medium Priority</option>
            <option value="Low">Low Priority</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'weightage' | 'chapter')}
            className="md:col-span-3 px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
          >
            <option value="weightage">Sort: Highest Weightage</option>
            <option value="chapter">Sort: Chapter A–Z</option>
          </select>
        </div>
      </section>

      {/* Dynamic Recharts Frequency Trend Chart */}
      <WeightageTrendChart
        allChapters={CHAPTER_WEIGHTAGE_DATA}
        filteredChapters={filtered}
        activeSubjectTab={subject}
        selectedChapter={selectedChapter}
        onSelectChapter={(ch) => setSelectedChapter(ch as ChapterWeightage | null)}
        isDark={isDark}
      />

      {/* Interactive Chapter Weightage Bars */}
      <section className="space-y-3">
        {filtered.map((item) => {
          const pctWidth = Math.min(100, Math.round((item.weightagePct / maxWeight) * 100));
          const isSelected =
            selectedChapter?.subject === item.subject &&
            selectedChapter?.chapter === item.chapter;
          return (
            <button
              key={`${item.subject}-${item.chapter}`}
              type="button"
              onClick={() =>
                setSelectedChapter(isSelected ? null : item)
              }
              className={`w-full text-left jdt-glass rounded-2xl p-4 sm:p-5 border space-y-2.5 transition cursor-pointer ${
                isSelected
                  ? 'border-cyan-400 dark:border-cyan-300 ring-2 ring-cyan-400/35 jdt-glow-sky'
                  : 'border-slate-200 dark:border-slate-700/80 hover:border-cyan-400/70'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-medium text-slate-900 dark:text-white">
                    {item.chapter}
                  </span>
                  <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-300">
                    {item.subject}{item.branch ? ` · ${item.branch}` : ''}
                  </span>
                  <span className="px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 text-xs text-indigo-700 dark:text-cyan-300">
                    Class {item.classLevel}
                  </span>
                  <span className={`px-2 py-0.5 rounded-lg border text-xs ${priorityClass(item.priority)}`}>
                    {item.priority}
                  </span>
                  {isSelected && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-cyan-500/15 text-cyan-700 dark:text-cyan-200 border border-cyan-400/50 text-xs">
                      <TrendingUp className="w-3 h-3" />
                      Showing trend
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3 font-mono-tabular text-sm">
                  <span className="text-slate-600 dark:text-slate-300">
                    Avg {item.avgQuestions} Qs/shift
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-cyan-50 dark:bg-cyan-950/80 text-cyan-800 dark:text-cyan-200 font-semibold">
                    ~{item.weightagePct.toFixed(1)}%
                  </span>
                </div>
              </div>

              {/* Smooth Gradient Weightage Bar */}
              <div className="h-2.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${subjectBarClass(item.subject)} transition-all duration-300`}
                  style={{ width: `${pctWidth}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                <div>
                  <span className="text-slate-800 dark:text-slate-100 font-medium">Key Topics: </span>
                  {item.keyTopics}
                </div>
                <span className="text-[11px] text-cyan-700 dark:text-cyan-300/90 shrink-0">
                  {isSelected ? 'Click to reset chart' : 'Click for yearly trend'}
                </span>
              </div>
            </button>
          );
        })}

        {filtered.length === 0 && (
          <div className="jdt-glass rounded-2xl p-8 text-center text-slate-600 dark:text-slate-300">
            No matching chapters found. Clear your search or switch subject tabs.
          </div>
        )}
      </section>
    </div>
  );
};
