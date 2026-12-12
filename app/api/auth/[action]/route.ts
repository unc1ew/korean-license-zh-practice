import {authAction} from '../../../../lib/account-auth';
export const dynamic='force-dynamic';
export async function POST(request:Request,{params}:{params:Promise<{action:string}>}){return authAction(request,(await params).action);}
