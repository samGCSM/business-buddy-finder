import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { User } from "@/types/user";
import { adminUsers } from "@/services/adminUsers";
import { getUsers } from "@/services/userService";

export const useUserActions = (users: User[], setUsers: (users: User[]) => void) => {
  const handleDeleteUser = async (id: number) => {
    try {
      await adminUsers({ action: "delete", user_id: id, reassign_to_id: null });
      const updatedUsers = users.filter((user) => user.id !== id);
      setUsers(updatedUsers);
      toast({
        title: "Success",
        description: "User deleted successfully",
      });
    } catch (error) {
      console.error('Error deleting user:', error);
      toast({
        title: "Error",
        description: "Failed to delete user",
        variant: "destructive",
      });
    }
  };

  const handleReassignAndDelete = async (userId: number, reassignToId: number | null) => {
    try {
      // Reassigning, clean-up and removing the sign-in account all happen on the backend
      await adminUsers({ action: "delete", user_id: userId, reassign_to_id: reassignToId });

      // Refresh user list
      const refreshed = await getUsers();
      setUsers(refreshed);

      toast({
        title: "Success",
        description: "User deleted and prospects reassigned successfully",
      });
    } catch (error) {
      console.error('Error deleting user:', error);
      toast({
        title: "Error",
        description: "Failed to delete user",
        variant: "destructive",
      });
    }
  };

  const handleUpdateUser = async (id: number, updates: Partial<User>) => {
    try {
      const { type, supervisor_id, full_name } = updates as any;
      await adminUsers({
        action: "update",
        user_id: id,
        ...(type !== undefined ? { type } : {}),
        ...(supervisor_id !== undefined ? { supervisor_id } : {}),
        ...(full_name !== undefined ? { full_name } : {}),
      });

      toast({
        title: "Success",
        description: "User updated successfully",
      });
    } catch (error) {
      console.error('Error updating user:', error);
      toast({
        title: "Error",
        description: "Failed to update user",
        variant: "destructive",
      });
    }
  };

  return {
    handleDeleteUser,
    handleReassignAndDelete,
    handleUpdateUser
  };
};