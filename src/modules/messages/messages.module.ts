import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../users/entities/user.entity.js';
import { ChatMessage } from './entities/chat-message.entity.js';
import { Conversation } from './entities/conversation.entity.js';
import {
  AdminMessagesController,
  UserMessagesController,
} from './messages.controllers.js';
import { MessagesService } from './messages.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Conversation, ChatMessage, User])],
  controllers: [AdminMessagesController, UserMessagesController],
  providers: [MessagesService],
})
export class MessagesModule {}
