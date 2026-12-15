import type { User } from '../users/users.interface.js';

declare module '@nestjs/authentication' {
    interface AuthenticationTypes {
        user: User;
    }
}
