import { useState } from "react";
import axios from "axios";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "./ui/dialog";
import { Badge } from "./ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Trash2, Key, Edit, AlertTriangle, Users } from "lucide-react";
import { toast } from "sonner";
import UserCreation from "./UserCreation";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

const WATCH_GROUPS = ["A", "B", "C", "D", "E", "F", "ADMIN"];

export default function UserManagement({ token, users, onUpdate }) {
  const [loading, setLoading] = useState(false);
  const [resetDialog, setResetDialog] = useState(false);
  const [editDialog, setEditDialog] = useState(false);
  const [deleteDialog, setDeleteDialog] = useState(false);
  const [watchGroupDialog, setWatchGroupDialog] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [newPassword, setNewPassword] = useState("");
  const [editData, setEditData] = useState({ name: "", role: "" });
  const [selectedWatchGroup, setSelectedWatchGroup] = useState("A");

  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };

  const openDeleteDialog = (user) => {
    setSelectedUser(user);
    setDeleteDialog(true);
  };

  const handleDeleteUser = async () => {
    if (!selectedUser) return;
    setLoading(true);
    
    try {
      await axios.delete(`${API}/users/${selectedUser.id}`, config);
      toast.success("User deleted successfully!");
      setDeleteDialog(false);
      setSelectedUser(null);
      if (onUpdate) onUpdate();
    } catch (error) {
      console.error("Delete error:", error);
      toast.error("Failed to delete user");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await axios.put(`${API}/users/${selectedUser.id}/reset-password`, { new_password: newPassword }, config);
      toast.success(`Password reset for ${selectedUser.name}!`);
      setResetDialog(false);
      setSelectedUser(null);
      setNewPassword("");
    } catch (error) {
      toast.error("Failed to reset password");
    } finally {
      setLoading(false);
    }
  };

  const handleEditUser = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      // For now, we'll just use password reset as edit functionality
      // In a full implementation, you'd add a proper edit endpoint
      toast.info("Edit functionality: You can change password and delete users. Name/role changes require backend update endpoint.");
      setEditDialog(false);
    } catch (error) {
      toast.error("Failed to update user");
    } finally {
      setLoading(false);
    }
  };

  const openEditDialog = (user) => {
    setSelectedUser(user);
    setEditData({ name: user.name, role: user.role });
    setEditDialog(true);
  };

  const openWatchGroupDialog = (user) => {
    setSelectedUser(user);
    setSelectedWatchGroup(user.watch_group || (user.role === "admin" ? "ADMIN" : "A"));
    setWatchGroupDialog(true);
  };

  const handleUpdateWatchGroup = async () => {
    if (!selectedUser) return;
    setLoading(true);
    try {
      await axios.put(
        `${API}/users/${selectedUser.id}/watch-group`,
        { watch_group: selectedWatchGroup },
        config
      );
      toast.success(`Watch group updated for ${selectedUser.name}!`);
      setWatchGroupDialog(false);
      setSelectedUser(null);
      if (onUpdate) onUpdate();
    } catch (error) {
      toast.error("Failed to update watch group");
    } finally {
      setLoading(false);
    }
  };

  const formatDateTime = (dateString) => {
    return new Date(dateString).toLocaleString();
  };

  console.log("UserManagement - users:", users); // Debug log

  return (
    <div className="space-y-4">
      <div className="grid gap-4">
        {!users || users.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-muted-foreground">
              {users === null || users === undefined ? "Loading users..." : "No users found. Click \"Create User\" below to add users."}
            </CardContent>
          </Card>
        ) : (
          users.map((userItem) => (
            <Card key={userItem.id} data-testid={`user-${userItem.id}`}>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <CardTitle>{userItem.display_name || userItem.name}</CardTitle>
                      <Badge variant={userItem.role === 'admin' ? 'default' : 'secondary'}>
                        {userItem.role === 'admin' ? 'Admin' : 'Employee'}
                      </Badge>
                      {userItem.watch_group && (
                        <Badge variant="outline" className="text-xs">
                          {userItem.watch_group === "ADMIN" ? "Admin" : `${userItem.watch_group} Watch`}
                        </Badge>
                      )}
                    </div>
                    <CardDescription>@{userItem.name} • {userItem.email}</CardDescription>
                  </div>
                  <div className="flex gap-2 flex-wrap justify-end">
                    <Button 
                      size="sm" 
                      variant="outline" 
                      onClick={() => openWatchGroupDialog(userItem)}
                      data-testid={`watch-group-${userItem.id}`}
                    >
                      <Users className="w-4 h-4 mr-2" />
                      Watch
                    </Button>
                    <Button 
                      size="sm" 
                      variant="outline" 
                      onClick={() => openEditDialog(userItem)}
                      data-testid={`edit-user-${userItem.id}`}
                    >
                      <Edit className="w-4 h-4 mr-2" />
                      Edit
                    </Button>
                    <Button 
                      size="sm" 
                      variant="outline" 
                      onClick={() => { setSelectedUser(userItem); setResetDialog(true); }}
                      data-testid={`reset-password-${userItem.id}`}
                    >
                      <Key className="w-4 h-4 mr-2" />
                      Reset Password
                    </Button>
                    <Button 
                      size="sm" 
                      variant="destructive" 
                      onClick={() => openDeleteDialog(userItem)}
                      data-testid={`delete-user-${userItem.id}`}
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Delete
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-sm text-muted-foreground">
                  <p>ID: {userItem.id}</p>
                  <p>Joined: {formatDateTime(userItem.created_at)}</p>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      <div className="flex justify-center mt-6">
        <UserCreation token={token} onUserCreated={onUpdate} />
      </div>

      <Dialog open={resetDialog} onOpenChange={setResetDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset Password</DialogTitle>
            <DialogDescription>
              Set a new password for {selectedUser?.name}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="space-y-2">
              <Label>New Password</Label>
              <Input
                type="password"
                placeholder="Enter new password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                data-testid="new-password-input"
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading} data-testid="submit-password-reset-btn">
              Reset Password
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editDialog} onOpenChange={setEditDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit User</DialogTitle>
            <DialogDescription>
              Update user information for {selectedUser?.name}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditUser} className="space-y-4">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input
                placeholder="User name"
                value={editData.name}
                onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                required
                data-testid="edit-user-name"
              />
            </div>
            <div className="space-y-2">
              <Label>Role</Label>
              <select
                className="w-full h-10 px-3 rounded-md border border-input bg-background"
                value={editData.role}
                onChange={(e) => setEditData({ ...editData, role: e.target.value })}
                data-testid="edit-user-role"
              >
                <option value="worker">Employee</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div className="p-4 bg-secondary rounded-md">
              <p className="text-sm text-muted-foreground">
                Note: To fully implement user editing, use the "Reset Password" button to change passwords, 
                and "Delete" to remove users. Full profile editing requires additional backend endpoints.
              </p>
            </div>
            <Button type="button" onClick={() => setEditDialog(false)} className="w-full">
              Close
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialog} onOpenChange={setDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="w-5 h-5" />
              Delete User
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to delete <strong>{selectedUser?.name}</strong>? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setDeleteDialog(false)} disabled={loading}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeleteUser} disabled={loading} data-testid="confirm-delete-user-btn">
              {loading ? "Deleting..." : "Delete User"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Watch Group Assignment Dialog */}
      <Dialog open={watchGroupDialog} onOpenChange={setWatchGroupDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Users className="w-5 h-5" />
              Assign Watch Group
            </DialogTitle>
            <DialogDescription>
              Assign <strong>{selectedUser?.name}</strong> to a watch group for the roster.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Watch Group</Label>
              <Select value={selectedWatchGroup} onValueChange={setSelectedWatchGroup}>
                <SelectTrigger data-testid="watch-group-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WATCH_GROUPS.map(group => (
                    <SelectItem key={group} value={group}>
                      {group === "ADMIN" ? "Admin" : `${group} Watch`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0 mt-4">
            <Button variant="outline" onClick={() => setWatchGroupDialog(false)} disabled={loading}>
              Cancel
            </Button>
            <Button onClick={handleUpdateWatchGroup} disabled={loading} data-testid="confirm-watch-group-btn">
              {loading ? "Saving..." : "Save Watch Group"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
