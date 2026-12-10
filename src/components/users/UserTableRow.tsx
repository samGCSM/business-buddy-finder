
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import type { User } from "@/types/user";
import { useState } from "react";
import { LastLoginStatus } from "./LastLoginStatus";
import { DeleteUserDialog } from "./DeleteUserDialog";
import { isSalesforceUserId } from "@/services/salesforce";
import { toast } from "@/hooks/use-toast";

interface UserTableRowProps {
  user: User;
  users: User[];
  formatDate: (date: string | null) => string;
  getNumericValue: (value: number | null | undefined) => number;
  onDelete: (id: number) => void;
  onReassignAndDelete: (userId: number, reassignToId: number | null) => Promise<void>;
  onChangePassword: (id: string) => void;
  onUpdateUser: (id: number, updates: Partial<User>) => Promise<void>;
  isSupervisor?: boolean;
  currentUserId?: number;
}

export const UserTableRow = ({ 
  user, 
  users,
  formatDate, 
  getNumericValue, 
  onDelete,
  onReassignAndDelete,
  onChangePassword,
  onUpdateUser,
  isSupervisor = false,
  currentUserId
}: UserTableRowProps) => {
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [fullName, setFullName] = useState(user.full_name || '');
  const [salesforceId, setSalesforceId] = useState(user.salesforce_user_id || '');

  // Skip rendering if supervisor is viewing and this is not one of their team members
  if (isSupervisor && user.supervisor_id !== currentUserId) {
    return null;
  }

  const handleRoleChange = async (newRole: string) => {
    try {
      await onUpdateUser(user.id, { type: newRole });
    } catch (error) {
      console.error('Error updating user role:', error);
    }
  };

  const handleSupervisorChange = async (supervisorId: string) => {
    try {
      const newSupervisorId = supervisorId === "none" ? null : parseInt(supervisorId);
      await onUpdateUser(user.id, { supervisor_id: newSupervisorId });
    } catch (error) {
      console.error('Error updating supervisor:', error);
    }
  };

  const handleFullNameSave = async () => {
    try {
      await onUpdateUser(user.id, { full_name: fullName });
    } catch (error) {
      console.error('Error updating full name:', error);
    }
  };

  const handleSalesforceIdSave = async () => {
    const next = salesforceId.trim();
    if (next === (user.salesforce_user_id || '')) return;
    if (next && !isSalesforceUserId(next)) {
      toast({
        title: "Check the Salesforce ID",
        description: "It should be 15 or 18 letters and digits starting with 005.",
        variant: "destructive",
      });
      return;
    }
    try {
      await onUpdateUser(user.id, { salesforce_user_id: next || null });
    } catch (error) {
      console.error('Error updating Salesforce ID:', error);
    }
  };

  const getSupervisorName = () => {
    if (!user.supervisor_id) return 'None';
    const supervisor = users.find(u => u.id === user.supervisor_id);
    return supervisor ? (supervisor.full_name || supervisor.email) : 'Unknown';
  };

  const supervisors = users.filter(u => u.type === 'supervisor' || u.type === 'admin');

  return (
    <tr key={user.id}>
      <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">
        {isEditing ? (
          <div className="flex gap-2">
            <Input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              onBlur={handleFullNameSave}
              placeholder="Enter full name"
              className="w-[180px]"
            />
          </div>
        ) : (
          user.full_name || '-'
        )}
      </td>
      {!isSupervisor && (
        <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">
          {isEditing ? (
            <Select defaultValue={user.type} onValueChange={handleRoleChange}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Select role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="user">User</SelectItem>
                <SelectItem value="supervisor">Supervisor</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
              </SelectContent>
            </Select>
          ) : (
            user.type
          )}
        </td>
      )}
      {!isSupervisor && (
        <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">
          {isEditing ? (
            <Select 
              defaultValue={user.supervisor_id?.toString() || "none"} 
              onValueChange={handleSupervisorChange}
            >
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Select supervisor" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None</SelectItem>
                {supervisors.map((supervisor) => (
                  <SelectItem key={supervisor.id} value={supervisor.id.toString()}>
                    {supervisor.full_name || supervisor.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            getSupervisorName()
          )}
        </td>
      )}
      {!isSupervisor && (
        <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">
          {isEditing ? (
            <Input
              value={salesforceId}
              onChange={(e) => setSalesforceId(e.target.value)}
              onBlur={handleSalesforceIdSave}
              placeholder="005..."
              aria-label={`Salesforce ID for ${user.full_name || user.email}`}
              className="w-[200px] font-mono"
            />
          ) : (
            <span className="font-mono">{user.salesforce_user_id || '-'}</span>
          )}
        </td>
      )}
      <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">
        <LastLoginStatus lastLogin={user.lastLogin} />
      </td>
      <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">
        {user.stats?.searches_last_30_days || 0}
      </td>
      <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">
        {getNumericValue(user.savedSearches)}
      </td>
      <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">
        {user.stats?.total_prospects || 0}
      </td>
      <td className="px-3 py-2 whitespace-nowrap text-right text-sm font-medium space-x-2">
        {/* Supervisors can only edit their team members, not delete them or change passwords */}
        {isSupervisor ? (
          <Button
            variant="outline"
            onClick={() => setIsEditing(!isEditing)}
          >
            {isEditing ? 'Done' : 'Edit'}
          </Button>
        ) : (
          user.type !== "admin" && (
            <>
              <Button
                variant="outline"
                onClick={() => setIsEditing(!isEditing)}
              >
                {isEditing ? 'Done' : 'Edit'}
              </Button>
              <Button
                variant="outline"
                onClick={() => onChangePassword(user.id.toString())}
              >
                Change Password
              </Button>
              <Button
                variant="destructive"
                onClick={() => setShowDeleteDialog(true)}
              >
                Delete
              </Button>
            </>
          )
        )}
      </td>
      <DeleteUserDialog
        open={showDeleteDialog}
        onOpenChange={setShowDeleteDialog}
        user={user}
        users={users}
        onConfirm={onReassignAndDelete}
      />
    </tr>
  );
};
