import {guard,json,draftKey} from '../../../lib/auth';
export const dynamic='force-dynamic';
export function GET(req){const denied=guard(req);return denied||json({key:draftKey()});}
