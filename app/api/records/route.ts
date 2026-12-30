// app/api/records/route.ts
// ✅ API กลางของฝั่งโมบาย — อ่าน/บันทึก records ผ่าน service role (ข้าม RLS)
//    GET  ?userId=&startDate=&endDate=  → คืน records ในช่วงวัน
//    POST {userId, recordDate, items[]} → ลบแถววันเดิมแล้วบันทึกชุดใหม่ (batch)
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('userId');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate') || startDate;
    if (!userId || !startDate) {
      return NextResponse.json({ success: false, error: 'ข้อมูลไม่ครบ' }, { status: 400 });
    }
    const { data, error } = await supabaseAdmin
      .from('records')
      .select('*')
      .eq('user_id', userId)
      .gte('record_date', startDate)
      .lte('record_date', endDate)
      .order('record_date', { ascending: false });
    if (error) throw error;
    return NextResponse.json({ success: true, records: data || [] });
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e?.message || 'เกิดข้อผิดพลาด' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, recordDate, items } = body;
    if (!userId || !recordDate || !Array.isArray(items)) {
      return NextResponse.json({ success: false, error: 'ข้อมูลไม่ครบ' }, { status: 400 });
    }

    // ลบแถวของวันเดิมก่อน (แทนที่ด้วยชุดใหม่ทั้งวัน)
    const { error: delErr } = await supabaseAdmin
      .from('records')
      .delete()
      .eq('user_id', userId)
      .eq('record_date', recordDate);
    if (delErr) throw delErr;

    // เฉพาะแถวที่ติ๊กทำ หรือ ความหวานที่มีรายการกิน
    const rows = items
      .filter((it: any) => it.is_completed === true || ((it.sweet_type || []).length > 0))
      .map((it: any) => ({
        user_id: userId,
        activity_id: it.activity_id,
        record_date: recordDate,
        is_completed: it.is_completed === true,
        exercise_minutes: it.exercise_minutes ?? null,
        weight: it.weight ?? null,
        blood_sugar: it.blood_sugar ?? null,
        sweet_type: it.sweet_type || [],
        notes: it.notes ?? null,
      }));

    if (rows.length > 0) {
      const { error: insErr } = await supabaseAdmin.from('records').insert(rows);
      if (insErr) throw insErr;
    }
    return NextResponse.json({ success: true, saved: rows.length });
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e?.message || 'เกิดข้อผิดพลาด' }, { status: 500 });
  }
}