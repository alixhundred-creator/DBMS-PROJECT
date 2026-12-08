import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarCheck2,
  ChevronDown,
  Clock,
  MapPin,
  MessageSquarePlus,
  Search,
  Star,
  Stethoscope,
  X,
} from 'lucide-react';
import { MediTraceDatabase, Physician } from '../types/meditrace';
import { getPhysicianFee } from '../data/meditraceStore';

interface DoctorOpinion {
  id: string;
  author: string;
  rating: number;
  tag: string;
  comment: string;
  date: string;
}

interface EnrichedDoctor {
  physician: Physician;
  imageUrl: string | null;
  qualification: string;
  experienceYears: number;
  location: string;
  conditions: string[];
  rating: number;
  opinionCount: number;
  opinionTags: string[];
  opinions: DoctorOpinion[];
  scheduleSummary: string;
  fee: number;
}

interface FindDoctorSectionProps {
  db: MediTraceDatabase;
  patientName: string;
  onSelectDoctorToBook: (physicianId: number) => void;
  onBackToPortal: () => void;
}

const DAYS_SHORT = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const OPINIONS_STORAGE_KEY = 'meditrace_doctor_opinions_v1';

interface StaticDoctorMeta {
  imageUrl: string;
  qualification: string;
  experienceYears: number;
  location: string;
  conditions: string[];
  baseRating: number;
  baseCount: number;
  opinionTags: string[];
  opinions: DoctorOpinion[];
}

const KNOWN_DOCTOR_META: Record<string, StaticDoctorMeta> = {
  'dr. ahmed raza': {
    imageUrl: '/src/assets/images/doctor_ahmed_raza_1796728077462.jpg',
    qualification: 'MBBS, MCPS (Family Medicine)',
    experienceYears: 14,
    location: 'Gulshan-e-Iqbal Clinic',
    conditions: ['Fever & Viral Infections', 'Anemia & Fatigue', 'Migraine & Headaches', 'Blood Pressure & Diabetes'],
    baseRating: 4.9,
    baseCount: 128,
    opinionTags: ['Thorough Diagnosis', 'Clear Explanations', 'Short Wait Time'],
    opinions: [
      {
        id: 'op-1',
        author: 'Ali K.',
        rating: 5,
        tag: 'Clear Explanations',
        comment: 'Explained my CBC hemoglobin results calmly and gave a practical recovery plan without unnecessary tests.',
        date: '2026-11-18',
      },
      {
        id: 'op-2',
        author: 'Sadia I.',
        rating: 5,
        tag: 'Thorough Diagnosis',
        comment: 'Very attentive consultation for recurring headaches and followed up carefully on my blood work.',
        date: '2026-11-04',
      },
    ],
  },
  'dr. fatima siddiqui': {
    imageUrl: '/src/assets/images/doctor_fatima_siddiqui_1796728078717.jpg',
    qualification: 'MBBS, FCPS (Internal Medicine)',
    experienceYears: 11,
    location: 'Clifton Medical Centre',
    conditions: ['Cholesterol & Lipid Care', 'Fatty Liver & LFTs', 'Thyroid Disorders', 'Metabolic Health'],
    baseRating: 4.8,
    baseCount: 94,
    opinionTags: ['Detailed Follow-ups', 'Metabolic & Liver Care', 'Clear Explanations'],
    opinions: [
      {
        id: 'op-3',
        author: 'Bilal A.',
        rating: 5,
        tag: 'Detailed Follow-ups',
        comment: 'Reviewed my liver function and lipid panel carefully and walked me through realistic diet targets.',
        date: '2026-11-21',
      },
      {
        id: 'op-4',
        author: 'Ayesha N.',
        rating: 5,
        tag: 'Metabolic & Liver Care',
        comment: 'Structured, reassuring approach to long-term sugar and cholesterol monitoring.',
        date: '2026-10-29',
      },
    ],
  },
  'dr. kamran ali': {
    imageUrl: '/src/assets/images/doctor_kamran_ali_1796728079141.jpg',
    qualification: 'MBBS, FCPS (Pediatrics)',
    experienceYears: 9,
    location: 'DHA Phase 5 Wing',
    conditions: ['Child Wellness & Growth', 'Pediatric Fevers', 'Urinary & Throat Infections', 'Preventive Guidance'],
    baseRating: 4.9,
    baseCount: 112,
    opinionTags: ['Child-Friendly Care', 'Short Wait Time', 'Clear Explanations'],
    opinions: [
      {
        id: 'op-5',
        author: 'Parent of Zainab F.',
        rating: 5,
        tag: 'Child-Friendly Care',
        comment: 'Kind and gentle with children. Answered all our questions clearly before ordering a routine urine test.',
        date: '2026-11-15',
      },
      {
        id: 'op-6',
        author: 'Usman T.',
        rating: 5,
        tag: 'Short Wait Time',
        comment: 'Punctual appointment slots and calm communication for first-time parents.',
        date: '2026-10-22',
      },
    ],
  },
};

type SortMode = 'az' | 'za' | 'rating' | 'fee-asc';

function loadSavedOpinions(): Record<number, DoctorOpinion[]> {
  try {
    const raw = localStorage.getItem(OPINIONS_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<number, DoctorOpinion[]>;
  } catch {
    return {};
  }
}

export const FindDoctorSection: React.FC<FindDoctorSectionProps> = ({
  db,
  patientName,
  onSelectDoctorToBook,
  onBackToPortal,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSpecialities, setSelectedSpecialities] = useState<string[]>([]);
  const [selectedLocations, setSelectedLocations] = useState<string[]>([]);
  const [selectedOpinions, setSelectedOpinions] = useState<string[]>([]);
  const [sortMode, setSortMode] = useState<SortMode>('az');

  const [openMenu, setOpenMenu] = useState<'speciality' | 'location' | 'opinion' | 'sort' | null>(null);
  const [specialitySearch, setSpecialitySearch] = useState('');
  const [locationSearch, setLocationSearch] = useState('');
  const [opinionSearch, setOpinionSearch] = useState('');

  const [brokenImages, setBrokenImages] = useState<Record<number, boolean>>({});
  const [customOpinions, setCustomOpinions] = useState<Record<number, DoctorOpinion[]>>(loadSavedOpinions);
  const [profileDoctorId, setProfileDoctorId] = useState<number | null>(null);

  const [newRating, setNewRating] = useState<number>(5);
  const [newTag, setNewTag] = useState('Clear Explanations');
  const [newComment, setNewComment] = useState('');

  const filterBarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (filterBarRef.current && !filterBarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setProfileDoctorId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const enrichedDoctors = useMemo<EnrichedDoctor[]>(() => {
    return db.physicians
      .filter((p) => p.is_active)
      .map((physician) => {
        const key = physician.full_name.trim().toLowerCase();
        const meta = KNOWN_DOCTOR_META[key];
        const slots = db.availability
          .filter((a) => a.physician_id === physician.physician_id)
          .map((a) => `${DAYS_SHORT[a.day_of_week] ?? ''} ${a.start_time}–${a.end_time}`);
        const extra = customOpinions[physician.physician_id] ?? [];
        const allOpinions = [...extra, ...(meta?.opinions ?? [])];

        const baseRating = meta?.baseRating ?? 4.7;
        const baseCount = meta?.baseCount ?? 18;
        const totalCount = baseCount + extra.length;
        const avgRating =
          extra.length > 0
            ? Number(
                (
                  (baseRating * baseCount + extra.reduce((s, o) => s + o.rating, 0)) /
                  totalCount
                ).toFixed(1)
              )
            : baseRating;

        const tags = Array.from(
          new Set([
            ...(meta?.opinionTags ?? ['Specialist Care', 'Clear Explanations']),
            ...extra.map((o) => o.tag),
            ...(avgRating >= 4.8 ? ['4.8+ Top Rated'] : []),
          ])
        );

        return {
          physician,
          imageUrl: meta?.imageUrl ?? null,
          qualification: meta?.qualification ?? `MBBS (${physician.specialization})`,
          experienceYears: meta?.experienceYears ?? 8,
          location: meta?.location ?? 'Main Clinic Campus',
          conditions: meta?.conditions ?? [physician.specialization, 'General Consultation'],
          rating: avgRating,
          opinionCount: totalCount,
          opinionTags: tags,
          opinions:
            allOpinions.length > 0
              ? allOpinions
              : [
                  {
                    id: `default-${physician.physician_id}`,
                    author: 'Verified Patient',
                    rating: 5,
                    tag: 'Specialist Care',
                    comment: `Attentive consultation and clear diagnostic guidance in ${physician.specialization}.`,
                    date: '2026-11-10',
                  },
                ],
          scheduleSummary: slots.length > 0 ? slots.join(' · ') : 'By clinic schedule',
          fee: getPhysicianFee(physician),
        };
      });
  }, [db.physicians, db.availability, customOpinions]);

  const allSpecialities = useMemo(
    () => Array.from(new Set(enrichedDoctors.map((d) => d.physician.specialization))).sort(),
    [enrichedDoctors]
  );

  const allLocations = useMemo(
    () => Array.from(new Set(enrichedDoctors.map((d) => d.location))).sort(),
    [enrichedDoctors]
  );

  const allOpinionFilters = useMemo(
    () => Array.from(new Set(enrichedDoctors.flatMap((d) => d.opinionTags))).sort(),
    [enrichedDoctors]
  );

  const filteredDoctors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = enrichedDoctors.filter((doc) => {
      if (
        selectedSpecialities.length > 0 &&
        !selectedSpecialities.includes(doc.physician.specialization)
      ) {
        return false;
      }
      if (selectedLocations.length > 0 && !selectedLocations.includes(doc.location)) {
        return false;
      }
      if (
        selectedOpinions.length > 0 &&
        !selectedOpinions.some((tag) => doc.opinionTags.includes(tag))
      ) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        doc.physician.full_name,
        doc.physician.specialization,
        doc.qualification,
        doc.location,
        ...doc.conditions,
        ...doc.opinionTags,
        ...doc.opinions.map((o) => o.comment),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    return [...list].sort((a, b) => {
      if (sortMode === 'az') return a.physician.full_name.localeCompare(b.physician.full_name);
      if (sortMode === 'za') return b.physician.full_name.localeCompare(a.physician.full_name);
      if (sortMode === 'rating') return b.rating - a.rating || b.opinionCount - a.opinionCount;
      return a.fee - b.fee;
    });
  }, [
    enrichedDoctors,
    searchQuery,
    selectedSpecialities,
    selectedLocations,
    selectedOpinions,
    sortMode,
  ]);

  const toggleItem = (list: string[], setList: React.Dispatch<React.SetStateAction<string[]>>, value: string) => {
    setList(list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
  };

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedSpecialities.length > 0 ||
    selectedLocations.length > 0 ||
    selectedOpinions.length > 0 ||
    sortMode !== 'az';

  const clearAllFilters = () => {
    setSearchQuery('');
    setSelectedSpecialities([]);
    setSelectedLocations([]);
    setSelectedOpinions([]);
    setSortMode('az');
    setSpecialitySearch('');
    setLocationSearch('');
    setOpinionSearch('');
  };

  const activeProfileDoctor =
    profileDoctorId !== null
      ? enrichedDoctors.find((d) => d.physician.physician_id === profileDoctorId) ?? null
      : null;

  const handleSubmitOpinion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProfileDoctor || !newComment.trim()) return;
    const pid = activeProfileDoctor.physician.physician_id;
    const entry: DoctorOpinion = {
      id: `user-${Date.now()}`,
      author: patientName,
      rating: newRating,
      tag: newTag,
      comment: newComment.trim(),
      date: new Date().toISOString().slice(0, 10),
    };
    const updated = {
      ...customOpinions,
      [pid]: [entry, ...(customOpinions[pid] ?? [])],
    };
    setCustomOpinions(updated);
    try {
      localStorage.setItem(OPINIONS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore storage quota errors
    }
    setNewComment('');
    setNewRating(5);
  };

  const sortLabel =
    sortMode === 'az'
      ? 'A - Z'
      : sortMode === 'za'
      ? 'Z - A'
      : sortMode === 'rating'
      ? 'Top Opinion'
      : 'Fee: Low to High';

  return (
    <div className="space-y-6">
      {/* Top Title & Search Header */}
      <section className="surface-card p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <button
              type="button"
              onClick={onBackToPortal}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4E69D6] hover:text-[#14181F] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to My Portal</span>
            </button>
            <h1
              className="text-3xl sm:text-4xl font-light tracking-tight text-[#14181F]"
              style={{ textWrap: 'balance' }}
            >
              Find a <span className="font-semibold">Doctor</span>
            </h1>
            <p className="text-sm text-[#526071] leading-relaxed">
              Explore clinic specialists and choose a doctor by specialty, clinic location,
              patient opinions, or condition.
            </p>
          </div>

          <div className="w-full sm:w-96">
            <label className="sr-only" htmlFor="find-doctor-search">
              Search by doctor, specialty, or condition
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#8492A6] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="find-doctor-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by doctor, condition, or clinic..."
                className="w-full pl-11 pr-10 py-3 text-sm border border-[#D4DDE8] rounded-full bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F] transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear doctor search"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#8492A6] hover:text-[#14181F] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Filter Bar: Speciality, Locations, Patient Opinion, Sort */}
        <div
          ref={filterBarRef}
          className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E5ECF4]"
        >
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Speciality Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'speciality' ? null : 'speciality')}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-full border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  selectedSpecialities.length > 0 || openMenu === 'speciality'
                    ? 'bg-[#14181F] text-white border-[#14181F]'
                    : 'bg-white text-[#14181F] border-[#D4DDE8] hover:border-[#14181F]'
                }`}
              >
                <span>
                  Speciality{selectedSpecialities.length > 0 ? ` (${selectedSpecialities.length})` : ''}
                </span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {openMenu === 'speciality' && (
                <div className="absolute left-0 top-full mt-2 w-72 bg-white border border-[#D4DDE8] rounded-2xl shadow-xl z-30 p-3 space-y-2.5">
                  <input
                    type="text"
                    value={specialitySearch}
                    onChange={(e) => setSpecialitySearch(e.target.value)}
                    placeholder="Search speciality..."
                    className="w-full px-3 py-2 text-xs border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]"
                  />
                  <div className="max-h-52 overflow-y-auto space-y-1">
                    <button
                      type="button"
                      onClick={() => setSelectedSpecialities([])}
                      className={`w-full text-left px-2.5 py-1.5 text-xs rounded-lg cursor-pointer ${
                        selectedSpecialities.length === 0
                          ? 'font-semibold text-[#4E69D6] bg-[#7B93F0]/10'
                          : 'text-[#526071] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      All Specialities
                    </button>
                    {allSpecialities
                      .filter((sp) => sp.toLowerCase().includes(specialitySearch.trim().toLowerCase()))
                      .map((sp) => (
                        <label
                          key={sp}
                          className="flex items-center gap-2.5 px-2.5 py-1.5 text-xs text-[#14181F] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={selectedSpecialities.includes(sp)}
                            onChange={() => toggleItem(selectedSpecialities, setSelectedSpecialities, sp)}
                            className="rounded border-[#CBD5E1] accent-[#14181F]"
                          />
                          <span>{sp}</span>
                        </label>
                      ))}
                  </div>
                </div>
              )}
            </div>

            {/* Locations Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'location' ? null : 'location')}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-full border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  selectedLocations.length > 0 || openMenu === 'location'
                    ? 'bg-[#14181F] text-white border-[#14181F]'
                    : 'bg-white text-[#14181F] border-[#D4DDE8] hover:border-[#14181F]'
                }`}
              >
                <span>
                  Locations{selectedLocations.length > 0 ? ` (${selectedLocations.length})` : ''}
                </span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {openMenu === 'location' && (
                <div className="absolute left-0 top-full mt-2 w-72 bg-white border border-[#D4DDE8] rounded-2xl shadow-xl z-30 p-3 space-y-2.5">
                  <input
                    type="text"
                    value={locationSearch}
                    onChange={(e) => setLocationSearch(e.target.value)}
                    placeholder="Search location..."
                    className="w-full px-3 py-2 text-xs border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]"
                  />
                  <div className="max-h-52 overflow-y-auto space-y-1">
                    <button
                      type="button"
                      onClick={() => setSelectedLocations([])}
                      className={`w-full text-left px-2.5 py-1.5 text-xs rounded-lg cursor-pointer ${
                        selectedLocations.length === 0
                          ? 'font-semibold text-[#4E69D6] bg-[#7B93F0]/10'
                          : 'text-[#526071] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      All Locations
                    </button>
                    {allLocations
                      .filter((loc) => loc.toLowerCase().includes(locationSearch.trim().toLowerCase()))
                      .map((loc) => (
                        <label
                          key={loc}
                          className="flex items-center gap-2.5 px-2.5 py-1.5 text-xs text-[#14181F] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={selectedLocations.includes(loc)}
                            onChange={() => toggleItem(selectedLocations, setSelectedLocations, loc)}
                            className="rounded border-[#CBD5E1] accent-[#14181F]"
                          />
                          <span>{loc}</span>
                        </label>
                      ))}
                  </div>
                </div>
              )}
            </div>

            {/* Patient Opinion / Preference Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'opinion' ? null : 'opinion')}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-full border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  selectedOpinions.length > 0 || openMenu === 'opinion'
                    ? 'bg-[#14181F] text-white border-[#14181F]'
                    : 'bg-white text-[#14181F] border-[#D4DDE8] hover:border-[#14181F]'
                }`}
              >
                <span>
                  Patient Opinion{selectedOpinions.length > 0 ? ` (${selectedOpinions.length})` : ''}
                </span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {openMenu === 'opinion' && (
                <div className="absolute left-0 top-full mt-2 w-72 bg-white border border-[#D4DDE8] rounded-2xl shadow-xl z-30 p-3 space-y-2.5">
                  <input
                    type="text"
                    value={opinionSearch}
                    onChange={(e) => setOpinionSearch(e.target.value)}
                    placeholder="Search patient opinion..."
                    className="w-full px-3 py-2 text-xs border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]"
                  />
                  <div className="max-h-52 overflow-y-auto space-y-1">
                    <button
                      type="button"
                      onClick={() => setSelectedOpinions([])}
                      className={`w-full text-left px-2.5 py-1.5 text-xs rounded-lg cursor-pointer ${
                        selectedOpinions.length === 0
                          ? 'font-semibold text-[#4E69D6] bg-[#7B93F0]/10'
                          : 'text-[#526071] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      All Opinions
                    </button>
                    {allOpinionFilters
                      .filter((tag) => tag.toLowerCase().includes(opinionSearch.trim().toLowerCase()))
                      .map((tag) => (
                        <label
                          key={tag}
                          className="flex items-center gap-2.5 px-2.5 py-1.5 text-xs text-[#14181F] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={selectedOpinions.includes(tag)}
                            onChange={() => toggleItem(selectedOpinions, setSelectedOpinions, tag)}
                            className="rounded border-[#CBD5E1] accent-[#14181F]"
                          />
                          <span>{tag}</span>
                        </label>
                      ))}
                  </div>
                </div>
              )}
            </div>

            {/* Sort Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'sort' ? null : 'sort')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-full bg-[#14181F] text-white border border-[#14181F] cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>{sortLabel}</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {openMenu === 'sort' && (
                <div className="absolute left-0 top-full mt-2 w-52 bg-white border border-[#D4DDE8] rounded-2xl shadow-xl z-30 p-1.5 space-y-0.5">
                  {(
                    [
                      { key: 'az', label: 'Name (A - Z)' },
                      { key: 'za', label: 'Name (Z - A)' },
                      { key: 'rating', label: 'Highest Patient Opinion' },
                      { key: 'fee-asc', label: 'Fee: Low to High' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        setSortMode(opt.key);
                        setOpenMenu(null);
                      }}
                      className={`w-full text-left px-3 py-2 text-xs rounded-xl cursor-pointer ${
                        sortMode === opt.key
                          ? 'bg-[#7B93F0]/15 text-[#14181F] font-semibold'
                          : 'text-[#526071] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="px-3 py-1.5 text-xs font-semibold text-[#D96B43] hover:underline cursor-pointer whitespace-nowrap"
              >
                Clear filters
              </button>
            )}
          </div>

          <p className="text-xs text-[#64748B] font-mono-tabular">
            Showing {filteredDoctors.length} of {enrichedDoctors.length} specialists
          </p>
        </div>
      </section>

      {/* Doctors Grid */}
      {filteredDoctors.length === 0 ? (
        <section className="surface-card p-10 text-center space-y-3">
          <p className="text-base font-semibold text-[#14181F]">
            No doctors match your selected filters.
          </p>
          <p className="text-sm text-[#526071]">
            Try clearing one of the speciality, location, or patient opinion filters to view all available physicians.
          </p>
          <button
            type="button"
            onClick={clearAllFilters}
            className="px-5 py-2 text-xs font-semibold text-white bg-[#14181F] hover:bg-[#262D38] rounded-full cursor-pointer"
          >
            Reset Filters
          </button>
        </section>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredDoctors.map((doc) => {
            const imgBroken = Boolean(brokenImages[doc.physician.physician_id]);
            const showPhoto = Boolean(doc.imageUrl) && !imgBroken;
            const initials = doc.physician.full_name
              .replace(/^Dr\.\s*/i, '')
              .split(' ')
              .map((s) => s[0])
              .slice(0, 2)
              .join('')
              .toUpperCase();
            const leadOpinion = doc.opinions[0];

            return (
              <article
                key={doc.physician.physician_id}
                className="surface-card overflow-hidden flex flex-col justify-between transition-transform duration-150 hover:-translate-y-0.5"
              >
                <div>
                  {/* Portrait Header */}
                  <div className="aspect-[4/3] bg-[#E8EEF6] overflow-hidden">
                    {showPhoto ? (
                      <img
                        src={doc.imageUrl!}
                        alt={`${doc.physician.full_name} — ${doc.physician.specialization}`}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({
                            ...prev,
                            [doc.physician.physician_id]: true,
                          }))
                        }
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <div className="w-full h-full next-up-gradient flex flex-col items-center justify-center text-white p-6">
                        <div className="w-16 h-16 rounded-full bg-white/20 flex items-center justify-center text-xl font-bold mb-2">
                          {initials}
                        </div>
                        <p className="text-sm font-semibold">{doc.physician.full_name}</p>
                        <p className="text-xs text-white/85">{doc.physician.specialization}</p>
                      </div>
                    )}
                  </div>

                  {/* Doctor Body */}
                  <div className="p-5 space-y-3">
                    <div>
                      <h2 className="text-lg font-bold text-[#14181F] leading-snug">
                        {doc.physician.full_name}
                      </h2>
                      <p className="text-xs text-[#526071] mt-0.5">{doc.qualification}</p>
                    </div>

                    <div className="space-y-1.5 text-xs text-[#526071]">
                      <div className="flex items-center gap-2">
                        <Stethoscope className="w-3.5 h-3.5 text-[#4E69D6] shrink-0" />
                        <span className="font-medium text-[#14181F]">{doc.physician.specialization}</span>
                        <span aria-hidden="true">·</span>
                        <span>{doc.experienceYears} yrs exp</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-[#D96B43] shrink-0" />
                        <span>{doc.location}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Star className="w-3.5 h-3.5 text-[#D96B43] fill-[#D96B43] shrink-0" />
                        <span className="font-mono-tabular font-semibold text-[#14181F]">
                          {doc.rating.toFixed(1)} / 5.0
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{doc.opinionCount} patient opinions</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular font-semibold text-[#14181F]">
                          PKR {doc.fee.toLocaleString()}
                        </span>
                      </div>
                      <div className="flex items-start gap-2">
                        <Clock className="w-3.5 h-3.5 text-[#526071] shrink-0 mt-0.5" />
                        <span className="font-mono-tabular text-[11px] leading-relaxed">
                          {doc.scheduleSummary}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-[#64748B] leading-relaxed">
                      <span className="font-semibold text-[#14181F]">Focus:</span>{' '}
                      {doc.conditions.join(' · ')}
                    </p>

                    {leadOpinion && (
                      <div className="pt-2.5 border-t border-[#E5ECF4] text-xs text-[#526071]">
                        <p className="line-clamp-2 italic">&ldquo;{leadOpinion.comment}&rdquo;</p>
                        <p className="text-[11px] text-[#8492A6] mt-1">
                          — {leadOpinion.author} · {leadOpinion.tag}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Actions */}
                <div className="px-5 pb-5 pt-1 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onSelectDoctorToBook(doc.physician.physician_id)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#14181F] hover:bg-[#262D38] rounded-full transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <CalendarCheck2 className="w-3.5 h-3.5" />
                    <span>Book Appointment</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setProfileDoctorId(doc.physician.physician_id)}
                    className="px-4 py-2.5 text-xs font-semibold text-[#14181F] bg-white border border-[#D4DDE8] hover:border-[#14181F] rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Opinions &amp; Profile
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Doctor Profile & Patient Opinions Modal */}
      {activeProfileDoctor && (
        <div
          className="fixed inset-0 z-50 bg-[#14181F]/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setProfileDoctorId(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[88vh] overflow-y-auto bg-white rounded-[24px] shadow-2xl border border-[#DCE4EE] p-6 sm:p-7 space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E5ECF4] pb-4">
              <div>
                <p className="text-xs font-semibold text-[#4E69D6]">
                  {activeProfileDoctor.physician.specialization} · {activeProfileDoctor.location}
                </p>
                <h3 className="text-2xl font-bold text-[#14181F] mt-0.5">
                  {activeProfileDoctor.physician.full_name}
                </h3>
                <p className="text-xs text-[#526071] mt-0.5">
                  {activeProfileDoctor.qualification} · {activeProfileDoctor.experienceYears} years experience
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProfileDoctorId(null)}
                aria-label="Close doctor profile"
                className="p-2 rounded-full bg-[#F8FAFC] border border-[#DCE4EE] text-[#526071] hover:text-[#14181F] hover:border-[#14181F] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                <span className="text-[#64748B] block">Patient Opinion</span>
                <span className="text-lg font-semibold text-[#14181F] font-mono-tabular mt-0.5 block">
                  {activeProfileDoctor.rating.toFixed(1)} / 5 ({activeProfileDoctor.opinionCount})
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                <span className="text-[#64748B] block">Consultation Fee</span>
                <span className="text-lg font-semibold text-[#14181F] font-mono-tabular mt-0.5 block">
                  PKR {activeProfileDoctor.fee.toLocaleString()}
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4] col-span-2">
                <span className="text-[#64748B] block">Clinic Timings</span>
                <span className="text-xs font-medium text-[#14181F] font-mono-tabular mt-1 block">
                  {activeProfileDoctor.scheduleSummary}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 text-sm text-[#526071]">
              <p className="text-xs font-semibold uppercase text-[#64748B]">
                Conditions &amp; Consultation Focus
              </p>
              <p className="text-[#14181F]">{activeProfileDoctor.conditions.join(' · ')}</p>
            </div>

            {/* Patient Opinions List */}
            <div className="space-y-3 border-t border-[#E5ECF4] pt-4">
              <h4 className="text-sm font-bold text-[#14181F]">
                Patient Opinions ({activeProfileDoctor.opinions.length} featured)
              </h4>
              <div className="space-y-2.5">
                {activeProfileDoctor.opinions.map((op) => (
                  <div
                    key={op.id}
                    className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4] space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#14181F]">
                        {op.author} · <span className="text-[#4E69D6]">{op.tag}</span>
                      </span>
                      <span className="font-mono-tabular text-[#526071]">
                        {op.rating}.0 / 5 · {op.date}
                      </span>
                    </div>
                    <p className="text-sm text-[#526071] leading-relaxed">{op.comment}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Share Your Opinion Form */}
            <form
              onSubmit={handleSubmitOpinion}
              className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4] space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[#14181F]">
                <MessageSquarePlus className="w-4 h-4 text-[#4E69D6]" />
                <span>Share Your Opinion About {activeProfileDoctor.physician.full_name}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-[#64748B] mb-1">
                    Rating
                  </label>
                  <select
                    value={newRating}
                    onChange={(e) => setNewRating(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-[#D4DDE8] rounded-xl bg-white"
                  >
                    <option value={5}>5 — Excellent</option>
                    <option value={4}>4 — Very Good</option>
                    <option value={3}>3 — Good</option>
                    <option value={2}>2 — Fair</option>
                    <option value={1}>1 — Needs Improvement</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-[#64748B] mb-1">
                    Highlight
                  </label>
                  <select
                    value={newTag}
                    onChange={(e) => setNewTag(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-[#D4DDE8] rounded-xl bg-white"
                  >
                    <option value="Clear Explanations">Clear Explanations</option>
                    <option value="Thorough Diagnosis">Thorough Diagnosis</option>
                    <option value="Short Wait Time">Short Wait Time</option>
                    <option value="Detailed Follow-ups">Detailed Follow-ups</option>
                    <option value="Child-Friendly Care">Child-Friendly Care</option>
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Write your feedback on consultation, clarity, or care..."
                  className="flex-1 min-w-[220px] px-3.5 py-2 text-xs border border-[#D4DDE8] rounded-xl bg-white focus:outline-none focus:border-[#14181F]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#4E69D6] hover:bg-[#3F59C9] rounded-full cursor-pointer whitespace-nowrap"
                >
                  Post Opinion
                </button>
              </div>
            </form>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-[#E5ECF4]">
              <button
                type="button"
                onClick={() => setProfileDoctorId(null)}
                className="px-5 py-2.5 text-xs font-semibold text-[#526071] hover:text-[#14181F] cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = activeProfileDoctor.physician.physician_id;
                  setProfileDoctorId(null);
                  onSelectDoctorToBook(id);
                }}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-semibold text-white bg-[#14181F] hover:bg-[#262D38] rounded-full cursor-pointer"
              >
                <CalendarCheck2 className="w-3.5 h-3.5" />
                <span>Book with {activeProfileDoctor.physician.full_name}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
