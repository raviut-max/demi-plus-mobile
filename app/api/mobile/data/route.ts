// app/api/mobile/data/route.ts
// ✅ v2 — 30 ธ.ค. 2569: เร่งความเร็ว — query ทั้งหมดแบบ Promise.all (เดิมรอต่อกัน 4-5 คิว)
//    + เพิ่ม withRecords=1 → คืน records วันนี้ใน request เดียว (page ไม่ต้อง fetch แยก)
//    + ลด payload: activities เลือกเฉพาะ field ที่ใช้
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('userId');
    const withRecords = searchParams.get('withRecords') === '1';
    if (!userId) {
      return NextResponse.json({ success: false, error: 'userId required' }, { status: 400 });
    }

    const today = new Date().toISOString().split('T')[0];

    // ✅ v2: profile ต้องได้ก่อน (ใช้ pamLevel) — query เดียว
    const { data: profile, error: pErr } = await supabaseAdmin
      .from('profiles').select('*').eq('id', userId).maybeSingle();
    if (pErr) throw pErr;
    if (!profile) {
      return NextResponse.json({ success: false, error: 'ไม่พบ profile' }, { status: 404 });
    }
    const pamLevel = profile.pam_level || 'L2';

    // ✅ v2: ที่เหลือ 4 query ยิงพร้อมกัน (เดิมรอต่อกัน)
    const [activitiesRes, goalsRes, dailyNoteRes, recordsRes] = await Promise.all([
      supabaseAdmin
        .from('activities')
        .select('id, activity_code, activity_name_th, description_th, activity_type, pam_level, sort_order, target_value, unit, is_active')
        .or(`pam_level.eq.${pamLevel},pam_level.eq.ALL`)
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
      supabaseAdmin
        .from('goals')
        .select('*')
        .eq('user_id', userId)
        .eq('goal_type', 'weekly_activity')
        .eq('status', 'active')
        .eq('is_current', true)
        .order('created_at', { ascending: false }),
      supabaseAdmin
        .from('daily_notes')
        .select('*')
        .eq('user_id', userId)
        .eq('note_date', today)
        .maybeSingle(),
      withRecords
        ? supabaseAdmin
            .from('records')
            .select('*')
            .eq('user_id', userId)
            .eq('record_date', today)
        : Promise.resolve({ data: [], error: null } as any),
    ]);

    if (activitiesRes.error) throw activitiesRes.error;
    if (goalsRes.error) console.warn('[data] goals:', goalsRes.error.message);
    if (dailyNoteRes.error) console.warn('[data] daily_notes:', dailyNoteRes.error.message);
    if (recordsRes.error) console.warn('[data] records:', recordsRes.error.message);

    return NextResponse.json({
      success: true,
      profile,
      activities: activitiesRes.data || [],
      goals: goalsRes.data || [],
      dailyNote: dailyNoteRes.data || null,
      records: withRecords ? (recordsRes.data || []) : undefined,
    });
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e?.message || 'error' }, { status: 500 });
  }
}

// POST — บันทึก daily note (คงเดิม)
export async function POST(req: NextRequest) {
  try {
    const { userId, noteDate, noteText } = await req.json();
    if (!userId || !noteDate || !noteText) {
      return NextResponse.json({ success: false, error: 'data incomplete' }, { status: 400 });
    }
    const { error } = await supabaseAdmin.from('daily_notes').upsert({
      user_id: userId,
      note_date: noteDate,
      note_text: noteText,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e?.message || 'error' }, { status: 500 });
  }
}