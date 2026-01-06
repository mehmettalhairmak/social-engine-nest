import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';

/**
 * NotificationProcessor
 *
 * Background worker that processes like notifications asynchronously.
 * Runs independently from HTTP request/response cycle.
 *
 * In production, this would:
 * - Send push notifications (FCM, APNs)
 * - Send email notifications
 * - Update WebSocket clients
 * - Write to notification inbox table
 */
@Processor('notifications')
export class NotificationProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationProcessor.name);

  async process(job: Job): Promise<void> {
    this.logger.log(`Processing job ${job.id} - ${job.name}`);

    const { postId, userId, timestamp } = job.data;

    try {
      // Simulate notification send (replace with actual notification service)
      await this.simulateNotificationSend(postId, userId, timestamp);

      this.logger.log(
        `Notification sent for post ${postId} (user: ${userId})`,
      );

      return;
    } catch (error) {
      this.logger.error(
        `Failed to process notification job ${job.id}: ${error.message}`,
      );
      throw error; // BullMQ will retry based on job configuration
    }
  }

  /**
   * Simulate notification sending
   *
   * In production:
   * - await this.fcmService.send(userId, notification)
   * - await this.emailService.send(userEmail, notification)
   * - await this.websocketGateway.emit(userId, notification)
   */
  private async simulateNotificationSend(
    postId: string,
    userId: string,
    timestamp: string,
  ): Promise<void> {
    // Simulate network delay
    await new Promise((resolve) => setTimeout(resolve, 100));

    this.logger.debug(
      `[NOTIFICATION] Post ${postId} liked by ${userId} at ${timestamp}`,
    );

    // In production, this would be:
    // await this.notificationService.sendPushNotification({
    //   userId: postAuthorId,
    //   title: 'New Like!',
    //   body: `Someone liked your post`,
    //   data: { postId, likerUserId: userId }
    // });
  }
}
