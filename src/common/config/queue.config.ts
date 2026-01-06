import { registerAs } from '@nestjs/config';

export default registerAs('queue', () => ({
  name: process.env.QUEUE_NAME || 'notifications',
}));
