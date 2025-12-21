import { useState } from "react";
import axios from "axios";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";
import { Trash2, Key, UserPlus } from "lucide-react";
import { toast } from "sonner";
import UserCreation from "./UserCreation";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function UserManagement({ token, users, onUpdate }) {
  const [loading, setLoading] = useState(false);
  const [resetDialog, setResetDialog] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [newPassword, setNewPassword] = useState("");

  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };

  const handleDeleteUser = async (userId, userName) => {
    if (!window.confirm(`Are you sure you want to delete ${userName}? This action cannot be undone.`)) return;
    
    try {
      await axios.delete(`${API}/users/${userId}`, config);
      toast.success("User deleted successfully!");
      if (onUpdate) onUpdate();
    } catch (error) {
      toast.error("Failed to delete user");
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

  const formatDateTime = (dateString) => {
    return new Date(dateString).toLocaleString();
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4">
        {users.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-muted-foreground">
              No users found
            </CardContent>
          </Card>
        ) : (
          users.map((worker) => (
            <Card key={worker.id} data-testid={`worker-${worker.id}`}>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <CardTitle>{worker.name}</CardTitle>
                      <Badge variant={worker.role === 'admin' ? 'default' : 'secondary'}>
                        {worker.role}
                      </Badge>
                    </div>
                    <CardDescription>{worker.email}</CardDescription>
                  </div>
                  <div className="flex gap-2">
                    <Button 
                      size="sm" 
                      variant="outline" 
                      onClick={() => { setSelectedUser(worker); setResetDialog(true); }}
                      data-testid={`reset-password-${worker.id}`}
                    >
                      <Key className="w-4 h-4 mr-2" />
                      Reset Password
                    </Button>
                    <Button 
                      size="sm" 
                      variant="destructive" 
                      onClick={() => handleDeleteUser(worker.id, worker.name)}
                      data-testid={`delete-user-${worker.id}`}
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Delete
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-sm text-muted-foreground">
                  <p>ID: {worker.id}</p>
                  <p>Joined: {formatDateTime(worker.created_at)}</p>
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
    </div>
  );
}
