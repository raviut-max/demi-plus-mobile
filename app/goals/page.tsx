// app/goals/page.tsx
// ✅ v3.2 — 26 ธ.ค. 2569: สีสดขึ้น + แชมเปี้ยน/กรีนโซน เป็นสีเขียว
//    - Header: ป้าย "L4 Champion" และ "Green Zone" = เขียว gradient (zone อื่นสีตามโซน)
//    - หัวข้อหมวด = gradient สดตัวอักษรขาว (เขียว/ฟ้า/ม่วง/ไวโอเลต)
//    - pill วัน/สัปดาห์ = gradient ฟ้า-cyan + เงา · พื้นหลังไล่เฉดสดขึ้น
//    - คง logic v3.1 ครบ: ซ่อนเป้าหมาย 0 วัน, notes, เป้าหมายหลัก, StarBackground
'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { checkSession, getProfile, getWeeklyGoals } from '@/lib/supabase/queries';
import { StarBackground } from '@/components/star-background';
import Image from 'next/image';
import { Trophy } from 'lucide-react';

// ✅ Long-term Goals 4 ข้อ (Core Performance Goals)
const LONG_TERM_GOALS = [
  { code: 'weight', name_th: 'น้ำหนักลด', description: 'ลดลงอย่างน้อย 5-10% และลด Visceral Fat' },
  { code: 'glucose', name_th: 'น้ำตาลลง', description: 'ควบคุมระดับน้ำตาลในเลือดให้เข้าสู่เกณฑ์ปกติ' },
  { code: 'medication', name_th: 'ลดยาได้', description: 'ปรับลดหรือหยุดยาภายใต้การกำกับของแพทย์' },
  { code: 'remission', name_th: 'ภาวะเบาหวานสงบ', description: 'บรรลุ HbA1c < 6.5% โดยไม่ต้องใช้ยาต่อเนื่อง' },
];

// ✅ v3.2: ป้ายระดับความพร้อม (L4 = เขียวสด Champion)
const levelBadgeClass = (lvl?: string | null) => {
  switch (lvl) {
    case 'L4': return 'bg-gradient-to-r from-green-500 to-emerald-500 text-white shadow-sm';
    case 'L3': return 'bg-gradient-to-r from-blue-500 to-sky-500 text-white shadow-sm';
    case 'L2': return 'bg-gradient-to-r from-amber-400 to-yellow-500 text-white shadow-sm';
    case 'L1': return 'bg-gradient-to-r from-red-500 to-rose-500 text-white shadow-sm';
    default: return 'bg-gray-200 text-gray-600';
  }
};
const levelLabel = (lvl?: string | null) => {
  switch (lvl) {
    case 'L4': return '🏆 L4 Champion';
    case 'L3': return 'L3';
    case 'L2': return 'L2';
    case 'L1': return 'L1';
    default: return lvl || 'L2';
  }
};
// ✅ v3.2: ป้าย Zone (Green = เขียวสด)
const zoneBadgeClass = (zone?: string | null) => {
  switch (zone) {
    case 'Green Zone': return 'bg-gradient-to-r from-green-500 to-emerald-500 text-white shadow-sm';
    case 'Yellow Zone': return 'bg-gradient-to-r from-amber-400 to-yellow-500 text-white shadow-sm';
    case 'Red Zone': return 'bg-gradient-to-r from-red-500 to-rose-500 text-white shadow-sm';
    default: return 'bg-gray-200 text-gray-600';
  }
};

interface WeeklyGoal {
  id: string;
  goal_name: string;
  goal_name_th: string;
  target_days: number;
  target_value?: number;
  target_unit?: string;
  primary_goal_note?: string;
  weekly_goal_note?: string;
}

export default function GoalsPage() {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [weeklyGoals, setWeeklyGoals] = useState<WeeklyGoal[]>([]);
  const [primaryGoal, setPrimaryGoal] = useState('');
  const [primaryGoalNote, setPrimaryGoalNote] = useState('');
  const [weeklyNote, setWeeklyNote] = useState('');
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const userData = checkSession();
    if (!userData) {
      router.push('/login');
      return;
    }
    setUser(userData);
    const fetchData = async () => {
      try {
        const [profileData, goalsData] = await Promise.all([
          getProfile(userData.id),
          getWeeklyGoals(userData.id)
        ]);
        setProfile(profileData);
        // ✅ กรอง goals ไม่ให้ซ้ำ (ใช้ Map เพื่อเก็บ goal_name ที่ไม่ซ้ำ)
        const uniqueGoalsMap = new Map<string, WeeklyGoal>();
        goalsData.forEach((goal: WeeklyGoal) => {
          if (!uniqueGoalsMap.has(goal.goal_name)) {
            uniqueGoalsMap.set(goal.goal_name, goal);
          }
        });
        // ✅ v3.1: ซ่อนเป้าหมาย 0 วัน (ยังจะไม่ทำ) — กรองออกก่อนแยกหมวด
        const uniqueGoals = Array.from(uniqueGoalsMap.values())
          .filter((g) => Number(g.target_days) > 0);
        setWeeklyGoals(uniqueGoals);
        // ✅ โหลด primary goal จาก profile
        if (profileData?.primary_goal_code) {
          setPrimaryGoal(profileData.primary_goal_code);
        }
        // ✅ หา goal แรกที่มี notes (ไม่ใช่แค่ goal แรก)
        const goalWithPrimaryNote = goalsData.find((g: WeeklyGoal) =>
          g.primary_goal_note && g.primary_goal_note.trim() !== ''
        );
        const goalWithWeeklyNote = goalsData.find((g: WeeklyGoal) =>
          g.weekly_goal_note && g.weekly_goal_note.trim() !== ''
        );
        if (goalWithPrimaryNote) {
          setPrimaryGoalNote(goalWithPrimaryNote.primary_goal_note || '');
        }
        if (goalWithWeeklyNote) {
          setWeeklyNote(goalWithWeeklyNote.weekly_goal_note || '');
        }
      } catch (error) {
        console.error('Error fetching data:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-sky-100 via-blue-50 to-cyan-100">
        <p className="text-gray-600">กำลังโหลด...</p>
      </div>
    );
  }

  // ✅ แยก goals ตามประเภท (เฉพาะที่ตั้ง > 0 วัน แล้ว)
  const foodGoals = weeklyGoals.filter(g =>
    ['stop_sweet', 'reduce_rice', 'protein_vegetable', 'carb_control', 'protein_intake', 'water_intake'].includes(g.goal_name)
  );
  const exerciseGoals = weeklyGoals.filter(g =>
    ['exercise_walk', 'stretching', 'cardio', 'strengthening', 'hiit'].includes(g.goal_name)
  );
  const measurementGoals = weeklyGoals.filter(g =>
    ['record_weight_sugar'].includes(g.goal_name)
  );
  const restGoals = weeklyGoals.filter(g =>
    ['sleep'].includes(g.goal_name)
  );

  // ✅ v3.2: pill วัน/สัปดาห์ แบบ gradient สด
  const DaysPill = ({ days }: { days: number }) => (
    <div className="bg-gradient-to-r from-blue-500 to-cyan-500 text-white text-xs font-bold px-3 py-1.5 rounded-full shadow-sm whitespace-nowrap">
      {days} วัน/สัปดาห์
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-100 via-blue-50 to-cyan-100 pb-20">
      <StarBackground />

      {/* Header */}
      <div className="relative z-10 max-w-md mx-auto px-4 py-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-800">เป้าหมายของฉัน</h1>
            {/* ✅ v3.2: ป้ายระดับ + Zone สีสด (Champion/Green = เขียว) */}
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <span className={`px-3 py-1 rounded-full text-xs font-bold ${levelBadgeClass(profile?.pam_level)}`}>
                {levelLabel(profile?.pam_level)}
              </span>
              <span className={`px-3 py-1 rounded-full text-xs font-bold ${zoneBadgeClass(profile?.zone)}`}>
                {profile?.zone || 'Green Zone'}
              </span>
            </div>
          </div>
          <Image src="/images/mascot-main.png" alt="Mascot" width={56} height={56} className="object-contain" />
        </div>

        {/* ✅ เป้าหมายหลัก 4 ประการ */}
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg border border-white/60 p-4 mb-6">
          <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
            <span className="w-8 h-8 bg-gradient-to-br from-purple-500 to-fuchsia-500 rounded-lg flex items-center justify-center shadow-sm">
              <Trophy className="w-4 h-4 text-white" />
            </span>
            เป้าหมายหลัก 4 ประการ
          </h2>
          <div className="space-y-3">
            {LONG_TERM_GOALS.map((goal) => {
              const isSelected = primaryGoal === goal.code;
              return (
                <div
                  key={goal.code}
                  className={`p-3 rounded-xl border-2 transition-all ${
                    isSelected
                      ? 'border-purple-400 bg-purple-100/70 shadow-sm'
                      : 'border-gray-200 bg-white opacity-70'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5">
                      {isSelected ? (
                        <span className="text-2xl">✅</span>
                      ) : (
                        <span className="text-2xl">⚪</span>
                      )}
                    </div>
                    <div className="flex-1">
                      <p className={`font-bold text-sm ${
                        isSelected ? 'text-purple-900' : 'text-gray-700'
                      }`}>
                        {goal.name_th}
                      </p>
                      <p className={`text-xs mt-0.5 ${
                        isSelected ? 'text-purple-700' : 'text-gray-500'
                      }`}>
                        {goal.description}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {/* ✅ แสดงหมายเหตุเป้าหมายหลัก */}
          {primaryGoalNote && (
            <div className="mt-4 p-3 bg-purple-100/80 border border-purple-300 rounded-lg">
              <p className="text-xs font-semibold text-purple-900 mb-1">📝 หมายเหตุเป้าหมายหลัก:</p>
              <p className="text-xs text-purple-800">{primaryGoalNote}</p>
            </div>
          )}
        </div>

        {/* ✅ เป้าหมายรายสัปดาห์ - อาหาร */}
        {foodGoals.length > 0 && (
          <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg border border-white/60 overflow-hidden mb-6">
            <div className="flex items-center gap-2 px-4 py-3 bg-gradient-to-r from-emerald-400 to-green-500">
              <span className="text-xl">🍚</span>
              <h2 className="text-base font-bold text-white">เป้าหมายรายสัปดาห์ - อาหาร</h2>
            </div>
            <div className="p-4 space-y-3">
              {foodGoals.map((goal) => (
                <div key={goal.id} className="flex items-center justify-between p-3 rounded-xl border border-green-100 bg-white shadow-sm">
                  <div className="flex-1">
                    <p className="text-sm font-bold text-gray-800">{goal.goal_name_th}</p>
                  </div>
                  <DaysPill days={goal.target_days} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ✅ เป้าหมายรายสัปดาห์ - ออกกำลังกาย */}
        {exerciseGoals.length > 0 && (
          <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg border border-white/60 overflow-hidden mb-6">
            <div className="flex items-center gap-2 px-4 py-3 bg-gradient-to-r from-sky-400 to-blue-500">
              <span className="text-xl">🧘</span>
              <h2 className="text-base font-bold text-white">เป้าหมายรายสัปดาห์ - ออกกำลังกาย</h2>
            </div>
            <div className="p-4 space-y-3">
              {exerciseGoals.map((goal) => (
                <div key={goal.id} className="flex items-center justify-between p-3 rounded-xl border border-sky-100 bg-white shadow-sm">
                  <div className="flex-1">
                    <p className="text-sm font-bold text-gray-800">{goal.goal_name_th}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {goal.target_value && (
                      <span className="text-xs font-semibold text-sky-700">{goal.target_value} {goal.target_unit}</span>
                    )}
                    <DaysPill days={goal.target_days} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ✅ เป้าหมายรายสัปดาห์ - วัดและบันทึก */}
        {measurementGoals.length > 0 && (
          <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg border border-white/60 overflow-hidden mb-6">
            <div className="flex items-center gap-2 px-4 py-3 bg-gradient-to-r from-fuchsia-400 to-purple-500">
              <span className="text-xl">📊</span>
              <h2 className="text-base font-bold text-white">เป้าหมายรายสัปดาห์ - วัดและบันทึก</h2>
            </div>
            <div className="p-4 space-y-3">
              {measurementGoals.map((goal) => (
                <div key={goal.id} className="flex items-center justify-between p-3 rounded-xl border border-purple-100 bg-white shadow-sm">
                  <div className="flex-1">
                    <p className="text-sm font-bold text-gray-800">{goal.goal_name_th}</p>
                  </div>
                  <DaysPill days={goal.target_days} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ✅ เป้าหมายรายสัปดาห์ - พักผ่อน */}
        {restGoals.length > 0 && (
          <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg border border-white/60 overflow-hidden mb-6">
            <div className="flex items-center gap-2 px-4 py-3 bg-gradient-to-r from-violet-400 to-purple-500">
              <span className="text-xl">🌙</span>
              <h2 className="text-base font-bold text-white">เป้าหมายรายสัปดาห์ - พักผ่อน</h2>
            </div>
            <div className="p-4 space-y-3">
              {restGoals.map((goal) => (
                <div key={goal.id} className="flex items-center justify-between p-3 rounded-xl border border-violet-100 bg-white shadow-sm">
                  <div className="flex-1">
                    <p className="text-sm font-bold text-gray-800">{goal.goal_name_th}</p>
                  </div>
                  <DaysPill days={goal.target_days} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ✅ แสดงหมายเหตุรายสัปดาห์ */}
        {weeklyNote && (
          <div className="bg-sky-100/80 border border-sky-300 rounded-xl p-4 mb-6">
            <h3 className="text-sm font-bold text-sky-900 mb-2 flex items-center gap-2">
              <span>📋</span> หมายเหตุรายสัปดาห์
            </h3>
            <p className="text-sm text-sky-800">{weeklyNote}</p>
          </div>
        )}
      </div>
    </div>
  );
}