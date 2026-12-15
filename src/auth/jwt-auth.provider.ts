import { Injectable } from '@nestjs/common';
import { AuthenticationRegistry, JwtBearerProvider, type JwtClaims } from '@nestjs/authentication';
import type { User } from '../users/users.interface.js';
import { UsersRepository } from '../users/users.repository.js';

@Injectable()
export class JwtAuth extends JwtBearerProvider<User> {
    constructor(
        private readonly usersRepository: UsersRepository,
        registry: AuthenticationRegistry,
    ) {
        super({ realm: 'notes' });
        registry.registerProvider(this);
    }

    // Called once the signature, `exp`, `iss` and `aud` checked out.
    // Returning null (the user was deleted) rejects the token.
    validate({ sub }: JwtClaims) {
        return sub ? this.usersRepository.findById(sub) : null;
    }
}
