// app/api/mobile/data/route.ts
// ✅ API ดึงข้อมูลรวมของฝั่งโมบาย (profile + activities + goals + daily_note)
//    ใช้ service role ข้าม RLS — เรียกครั้งเดียวได้ครบ
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('userId');
    if (!userId) {
      return NextResponse.json({ success: false, error: 'userId required' }, { status: 400 });
    }

    // 1. Profile
    const { data: profile, error: pErr } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (pErr) throw pErr;
    if (!profile) {
      return NextResponse.json({ success: false, error: 'ไม่พบ profile' }, { status: 404 });
    }

    const pamLevel = profile.pam_level || 'L2';

    // 2. Activities ตาม PAM Level
    const { data: activities } = await supabaseAdmin
      .from('activities')
      .select('*')
      .or(`pam_level.eq.${pamLevel},pam_level.eq.ALL`)
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    // 3. Weekly Goals (active + is_current)
    const { data: goals } = await supabaseAdmin
      .from('goals')
      .select('*')
      .eq('user_id', userId)
      .eq('goal_type', 'weekly_activity')
      .eq('status', 'active')
      .eq('is_current', true)
      .order('created_at', { ascending: false });

    // 4. Daily Note วันนี้
    const today = new Date().toISOString().split('T')[0];
    const { data: dailyNote } = await supabaseAdmin
      .from('daily_notes')
      .select('*')
      .eq('user_id', userId)
      .eq('note_date', today)
      .maybeSingle();

    return NextResponse.json({
      success: true,
      profile,
      activities: activities || [],
      goals: goals || [],
      dailyNote: dailyNote || null,
    });
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e?.message || 'error' }, { status: 500 });
  }
}

// POST — บันทึก daily note
export async function POST(req: NextRequest) {
  try {
    const { userId, noteDate, noteText } = await req.json();
    if (!userId || !noteDate || !noteText) {
      return NextResponse.json({ success: false, error: 'data incomplete' }, { status: 400 });
    }
    // upsert (ถ้ามีวันเดิม → update, ยังไม่มี → insert)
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