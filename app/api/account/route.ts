import { identity,json } from '../../../lib/account-auth';
export const dynamic='force-dynamic';
export async function GET(request:Request){return json({user:await identity(request)});}
