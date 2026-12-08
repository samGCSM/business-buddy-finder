import { supabase } from "@/integrations/supabase/client";

export const sendNotification = async (recipientId: number, message: string, prospectId: string, content: string) => {
  try {
    if (!recipientId) return;
    const { error } = await (supabase.rpc as any)('send_notification', {
      _recipient: recipientId,
      _message: message,
      _prospect_id: prospectId,
      _content: content,
    });
    if (error) {
      console.error('Error sending notification:', error);
      return;
    }

    // Trigger real-time notification
    const channel = supabase.channel('notifications');
    channel.send({
      type: 'broadcast',
      event: 'new_notification',
      payload: { userId: recipientId }
    });

  } catch (error) {
    console.error('Error sending notification:', error);
  }
};

export const setupNotificationListener = (userId: number, onNotification: () => void) => {
  const channel = supabase.channel('notifications')
    .on(
      'broadcast',
      { event: 'new_notification' },
      (payload) => {
        if (payload.payload.userId === userId) {
          onNotification();
        }
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
};