import {db} from '../../../lib/supabase';
import {guard,json} from '../../../lib/auth';
export const dynamic='force-dynamic';
export async function GET(req){
 const denied=guard(req);if(denied)return denied;
 const {data,error}=await db().rpc('vault_folders');
 return error?json({error:'Unable to load collections.'},500):json(data||[]);
}
