// app/progress/page.tsx
// ✅ v3 — 30 ธ.ค. 2569: ดึงข้อมูลผ่าน API routes (service role) แทน client query ที่โดน RLS บล็อก
//    - profile + activities + goals ← /api/mobile/data
//    - records 7 วัน ← /api/mobile/records
//    - แก้ชื่อแสดง: first_name + last_name (เดิมอ่าน full_name ซึ่งไม่มีจริง → ขึ้น "ผู้ใช้")
//    - เป้าหมาย 0 วัน (ยังจะไม่ทำ) → ซ่อนแถวนั้น (สอดคล้องหน้า /goals)
//    - คง UI เดิม: badge PAM/Champion/Step, แถบความคืบหน้า, pill สถานะ, สถิติหวาน/น้ำหนัก/น้ำตาล
'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { checkSession } from '@/lib/supabase/queries';
import { StarBackground } from '@/components/star-background';
import Image from 'next/image';
import { CheckCircle, Trophy, TrendingUp, AlertCircle } from 'lucide-react';

// =====================================================
// Interfaces
// =====================================================
interface Activity {
  id: string;
  activity_code: string;
  activity_name_th: string;
  description_th: string | null;
  activity_type: string;
  pam_level: string;
  sort_order: number;
}
interface RecordData {
  id: string;
  activity_id: string;
  record_date: string;
  is_completed: boolean;
  weight?: number;
  blood_sugar?: number;
  sweet_type?: string[];
  exercise_minutes?: number;
}
interface WeeklyGoal {
  id: string;
  activity_id: string;
  goal_name?: string;
  target_days: number;
  target_value?: number;
}
interface SweetTypeCount {
  sweetType: string;
  count: number;
  icon: string;
}
interface ActivityStats {
  activity: Activity;
  completedDays: number;
  targetDays: number;
  percentage: number;
  status: 'เก่ง' | 'ดี' | 'ต้องปรับปรุง';
  latestWeight?: number;
  latestBloodSugar?: number;
  sweetTypeCounts: SweetTypeCount[];
}

// =====================================================
// ตัวเลือกความหวาน
// =====================================================
const sweetOptions = [
  { value: 'ผลไม้หวาน', icon: '🍈' },
  { value: 'ปรุงเติมน้ำตาล', icon: '🍜' },
  { value: 'กับข้าวหวาน', icon: '🍳' },
  { value: 'น้ำหวาน', icon: '🥤' },
  { value: 'ขนมไทย', icon: '🍮' },
  { value: 'ขนมฝรั่ง', icon: '🍰' },
  { value: 'อื่นๆ', icon: '🍪' },
];

const getPamLevelName = (level: string): string => {
  switch (level) {
    case 'L1': return 'Deny';
    case 'L2': return 'General';
    case 'L3': return 'Intensive';
    case 'L4': return 'Champion';
    default: return level;
  }
};

// =====================================================
// Main Component
// =====================================================
export default function ProgressPage() {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [records, setRecords] = useState<RecordData[]>([]);
  const [weeklyGoals, setWeeklyGoals] = useState<WeeklyGoal[]>([]);
  const [activityStats, setActivityStats] = useState<ActivityStats[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const userData = checkSession();
    if (!userData) {
      router.push('/login');
      return;
    }
    setUser(userData);
    fetchData(userData);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  // =====================================================
  // ✅ v3: โหลดข้อมูลทั้งหมดผ่าน API routes (ข้าม RLS)
  // =====================================================
  const fetchData = async (userData: any) => {
    try {
      // 1) profile + activities + goals
      const dataRes = await fetch(`/api/mobile/data?userId=${userData.id}`);
      const dataJson = await dataRes.json();
      if (!dataRes.ok || !dataJson.success) {
        console.error('❌ [progress] data API:', dataJson.error);
        return;
      }
      const profileData = dataJson.profile;
      const activitiesData: Activity[] = dataJson.activities || [];
      const goalsData: WeeklyGoal[] = dataJson.goals || [];
      setProfile(profileData);
      setActivities(activitiesData);
      setWeeklyGoals(goalsData);

      // 2) records 7 วันล่าสุด
      const today = new Date();
      const start = new Date();
      start.setDate(today.getDate() - 6);
      const startDate = start.toISOString().split('T')[0];
      const endDate = today.toISOString().split('T')[0];
      const recRes = await fetch(`/api/mobile/records?userId=${userData.id}&startDate=${startDate}&endDate=${endDate}`);
      const recJson = await recRes.json();
      const recordsData: RecordData[] = recJson.success ? (recJson.records || []) : [];
      setRecords(recordsData);
      console.log('📥 [progress] records 7 วัน:', recordsData.length, 'แถว');

      // 3) คำนวณสถิติ
      const stats = calculateActivityStats(activitiesData, recordsData, goalsData);
      setActivityStats(stats);
    } catch (error) {
      console.error('❌ Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  // =====================================================
  // คำนวณสถิติแต่ละกิจกรรม
  // =====================================================
  const calculateActivityStats = (
    acts: Activity[],
    recs: RecordData[],
    goals: WeeklyGoal[]
  ): ActivityStats[] => {
    const stats: ActivityStats[] = [];
    acts.forEach(activity => {
      // ✅ v3: เป้าหมาย 0 วัน (ยังจะไม่ทำ) → ข้ามแถวนี้
      const goal = goals.find(g => g.activity_id === activity.id);
      if (goal && Number(goal.target_days) === 0) return;
      const targetDays = goal ? Number(goal.target_days) : 7;

      const activityRecords = recs.filter(r => r.activity_id === activity.id);
      const completedDays = activityRecords.filter(r => r.is_completed).length;
      const percentage = targetDays > 0 ? Math.round((completedDays / targetDays) * 100) : 0;

      let status: 'เก่ง' | 'ดี' | 'ต้องปรับปรุง' = 'ต้องปรับปรุง';
      if (percentage >= 80) status = 'เก่ง';
      else if (percentage >= 50) status = 'ดี';

      const sortedRecords = [...activityRecords].sort((a, b) =>
        new Date(b.record_date).getTime() - new Date(a.record_date).getTime()
      );
      const latestRecord = sortedRecords[0];

      const sweetTypeMap = new Map<string, number>();
      activityRecords.forEach(r => {
        if (r.sweet_type && Array.isArray(r.sweet_type)) {
          r.sweet_type.forEach(sweet => {
            sweetTypeMap.set(sweet, (sweetTypeMap.get(sweet) || 0) + 1);
          });
        }
      });
      const sweetTypeCounts: SweetTypeCount[] = [];
      sweetTypeMap.forEach((count, sweetType) => {
        const option = sweetOptions.find(o => o.value === sweetType);
        sweetTypeCounts.push({ sweetType, count, icon: option?.icon || '🍪' });
      });
      sweetTypeCounts.sort((a, b) => b.count - a.count);

      stats.push({
        activity,
        completedDays,
        targetDays,
        percentage,
        status,
        latestWeight: latestRecord?.weight,
        latestBloodSugar: latestRecord?.blood_sugar,
        sweetTypeCounts,
      });
    });
    return stats.sort((a, b) => (a.activity.sort_order || 0) - (b.activity.sort_order || 0));
  };

  // =====================================================
  // Helpers UI
  // =====================================================
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'เก่ง': return 'bg-gradient-to-r from-green-500 to-emerald-500 text-white border-green-300';
      case 'ดี': return 'bg-gradient-to-r from-yellow-400 to-orange-400 text-white border-yellow-300';
      default: return 'bg-gradient-to-r from-blue-400 to-cyan-400 text-white border-blue-300';
    }
  };
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'เก่ง': return <CheckCircle className="w-4 h-4" />;
      case 'ดี': return <TrendingUp className="w-4 h-4" />;
      default: return <AlertCircle className="w-4 h-4" />;
    }
  };
  const getProgressBarColor = (percentage: number) => {
    if (percentage >= 80) return 'from-green-500 to-emerald-500';
    if (percentage >= 50) return 'from-green-400 to-lime-400';
    return 'from-green-300 to-teal-300';
  };
  // ✅ v3: ชื่อจริงจาก first_name + last_name (เดิมอ่าน full_name ที่ไม่มีในตาราง)
  const getPatientFullName = () => {
    if (!profile) return 'กำลังโหลด...';
    if (profile.first_name && profile.last_name) return `${profile.first_name} ${profile.last_name}`;
    if (profile.first_name) return profile.first_name;
    if (profile.full_name) return profile.full_name;
    return profile.hospital_number || 'ผู้ใช้';
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  const foodStats = activityStats.filter(s => s.activity.activity_type === 'food');
  const exerciseStats = activityStats.filter(s => s.activity.activity_type === 'exercise');
  const measurementStats = activityStats.filter(s => s.activity.activity_type === 'measurement');
  const restStats = activityStats.filter(s => s.activity.activity_type === 'rest');

  // =====================================================
  // ตัวช่วย render แถวกิจกรรม (ใช้ร่วมกันทุกหมวด)
  // =====================================================
  const renderStatRow = (stat: ActivityStats, withDescription: boolean) => (
    <div className="border-b border-gray-100 last:border-b-0 pb-4 last:pb-0">
      <div className="flex items-center justify-between mb-2">
        <div className="flex-1">
          <p className="text-sm font-bold text-gray-800">{stat.activity.activity_name_th}</p>
          {withDescription && stat.activity.description_th && (
            <p className="text-xs text-gray-500 mt-0.5">{stat.activity.description_th}</p>
          )}
          <p className="text-xs text-gray-500 mt-1">
            {stat.completedDays}/{stat.targetDays} วัน - {stat.percentage}%
          </p>
        </div>
        <div className={`flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-semibold ${getStatusColor(stat.status)}`}>
          {getStatusIcon(stat.status)}
          {stat.status}
        </div>
      </div>
      <div className="h-2.5 bg-gray-200 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full bg-gradient-to-r ${getProgressBarColor(stat.percentage)} transition-all`}
          style={{ width: `${Math.min(100, stat.percentage)}%` }}
        />
      </div>
      {/* สถิติความหวาน */}
      {stat.activity.activity_code === 'stop_sweet' && stat.sweetTypeCounts.length > 0 && (
        <div className="mt-2">
          <p className="text-xs text-gray-500 mb-1">กิน: </p>
          <div className="flex flex-wrap gap-1">
            {stat.sweetTypeCounts.map((item, idx) => (
              <span key={idx} className="inline-flex items-center gap-1 bg-red-100 text-red-700 text-xs px-2 py-1 rounded-full">
                {item.icon} {item.sweetType} {item.count} ครั้ง
              </span>
            ))}
          </div>
        </div>
      )}
      {/* น้ำหนัก / น้ำตาล ล่าสุด */}
      {stat.activity.activity_code === 'record_weight_sugar' && (stat.latestWeight != null || stat.latestBloodSugar != null) && (
        <div className="mt-2 flex gap-3 flex-wrap">
          {stat.latestWeight != null && (
            <div className="flex items-center gap-2 bg-purple-50 px-3 py-2 rounded-lg">
              <span className="text-sm">⚖️</span>
              <div>
                <p className="text-[10px] text-gray-500">น้ำหนัก</p>
                <p className="text-sm font-bold text-purple-700">{Number(stat.latestWeight).toFixed(1)} kg</p>
              </div>
            </div>
          )}
          {stat.latestBloodSugar != null && (
            <div className="flex items-center gap-2 bg-red-50 px-3 py-2 rounded-lg">
              <span className="text-sm">💉</span>
              <div>
                <p className="text-[10px] text-gray-500">น้ำตาล</p>
                <p className="text-sm font-bold text-red-700">{Number(stat.latestBloodSugar).toFixed(0)} mg/dL</p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderSection = (title: string, emoji: string, headerBg: string, list: ActivityStats[]) => {
    if (list.length === 0) return null;
    return (
      <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg border border-white/50 overflow-hidden mb-4">
        <div className={`flex items-center gap-2 px-4 py-3 ${headerBg}`}>
          <span className="text-xl">{emoji}</span>
          <h2 className="text-base font-bold text-gray-800">{title}</h2>
        </div>
        <div className="p-4 space-y-4">
          {list.map((stat, idx) => (
            <div key={stat.activity.id || idx}>{renderStatRow(stat, true)}</div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-sky-100 to-cyan-50 pb-20">
      <StarBackground />
      <div className="max-w-md mx-auto px-4 py-6 relative z-10">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-bold text-gray-800">{getPatientFullName()}</h1>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span className={`px-2 py-1 rounded-full text-xs font-semibold ${
                profile?.pam_level === 'L4' ? 'bg-green-100 text-green-700' :
                profile?.pam_level === 'L3' ? 'bg-blue-100 text-blue-700' :
                profile?.pam_level === 'L2' ? 'bg-yellow-100 text-yellow-700' :
                'bg-red-100 text-red-700'
              }`}>
                {profile?.pam_level || 'L2'}
              </span>
              <span className="text-sm font-semibold text-gray-700">
                {getPamLevelName(profile?.pam_level || 'L2')}
              </span>
              {profile?.pam_level === 'L4' && <Trophy className="w-4 h-4 text-yellow-600" />}
              <span className="text-xs text-gray-500">•</span>
              <span className="text-xs text-gray-600">{profile?.current_step || 'Starter'}</span>
            </div>
          </div>
          <Image src="/images/mascot-main.png" alt="Mascot" width={56} height={56} className="object-contain" />
        </div>

        {/* ✅ v3: ช่วงข้อมูลที่แสดง */}
        <p className="text-[11px] text-gray-500 mb-3 text-center">
          📅 ความคืบหน้า 7 วันล่าสุด · บันทึกแล้ว {new Set(records.map(r => r.record_date)).size} วัน
        </p>

        {renderSection('อาหาร', '🍚', 'bg-[#ECFDF5]', foodStats)}
        {renderSection('ออกกำลังกาย', '🧘', 'bg-[#EFF6FF]', exerciseStats)}
        {renderSection('วัดและบันทึก', '📊', 'bg-[#FDF4FF]', measurementStats)}
        {renderSection('พักผ่อน', '🌙', 'bg-[#EDE9FE]', restStats)}

        {activityStats.length === 0 && (
          <div className="bg-white/80 rounded-2xl shadow-lg border border-white/50 p-8 text-center text-gray-500">
            <p>ยังไม่มีกิจกรรมให้แสดง</p>
          </div>
        )}
      </div>
    </div>
  );
}