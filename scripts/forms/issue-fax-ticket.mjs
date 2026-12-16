// Trusted desk only. Never serve this command or its credentials to visitors.
import {randomBytes,createHash} from 'node:crypto';
import {redis} from '../../api/express-fax.mjs';
const ticket=randomBytes(12).toString('hex');
if(await redis(process.env,['SET','ticket:'+createHash('sha256').update(ticket).digest('hex'),'1','EX',180,'NX'])!=='OK')throw Error('Ticket unavailable');
process.stdout.write(ticket+'\n');
