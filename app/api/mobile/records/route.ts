// app/api/mobile/records/route.ts
// ✅ API สำหรับฝั่งโมบาย — อ่าน/เขียน records ผ่าน service role (ข้าม RLS)
//    GET  ?userId=&startDate=&endDate=  → คืน records ในช่วงวัน
//    POST {userId, recordDate, activityIds, records[]} → ลบแถววันเดิมแล้วบันทึกชุดใหม่
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('userId');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate') || startDate;
    if (!userId) {
      return NextResponse.json({ success: false, error: 'userId required' }, { status: 400 });
    }
    let query = supabaseAdmin
      .from('records')
      .select('*')
      .eq('user_id', userId)
      .order('record_date', { ascending: false });
    if (startDate) query = query.gte('record_date', startDate);
    if (endDate) query = query.lte('record_date', endDate);
    const { data, error } = await query;
    if (error) throw error;
    return NextResponse.json({ success: true, records: data || [] });
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e?.message || 'error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, recordDate, records } = body;
    if (!userId || !recordDate) {
      return NextResponse.json({ success: false, error: 'userId + recordDate required' }, { status: 400 });
    }

    // ลบแถวของวันเดิมก่อน
    const { error: delErr } = await supabaseAdmin
      .from('records')
      .delete()
      .eq('user_id', userId)
      .eq('record_date', recordDate);
    if (delErr) throw delErr;

    // INSERT ชุดใหม่
    if (Array.isArray(records) && records.length > 0) {
      const rows = records.map((r: any) => ({
        user_id: userId,
        activity_id: r.activity_id,
        record_date: recordDate,
        is_completed: r.is_completed === true,
        exercise_minutes: r.exercise_minutes ?? null,
        weight: r.weight ?? null,
        blood_sugar: r.blood_sugar ?? null,
        sweet_type: r.sweet_type ?? [],
        notes: r.notes ?? null,
      }));
      const { error: insErr } = await supabaseAdmin.from('records').insert(rows);
      if (insErr) throw insErr;
    }

    return NextResponse.json({ success: true, saved: records?.length || 0 });
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e?.message || 'error' }, { status: 500 });
  }
}