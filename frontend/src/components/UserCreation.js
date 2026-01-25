import { useState } from "react";
import axios from "axios";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

const WATCH_GROUPS = ["A", "B", "C", "D", "E", "F"];

export default function UserCreation({ token, onUserCreated }) {
  const [loading, setLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [userData, setUserData] = useState({
    password: "",
    name: "",
    phone: "",
    role: "worker",
    watch_group: "A"
  });

  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };

  const generateEmail = (name) => {
    // Generate email from name: "John Doe" -> "john.doe@company.com"
    const cleanName = name.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim().replace(/\s+/g, '.');
    return `${cleanName}@company.com`;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      // Generate email from name
      const email = generateEmail(userData.name);
      const submitData = {
        ...userData,
        email: email,
        // Set watch_group to ADMIN for admin users
        watch_group: userData.role === "admin" ? "ADMIN" : userData.watch_group
      };
      
      await axios.post(`${API}/admin/users`, submitData, config);
      toast.success(`User created successfully! Email: ${email}`);
      setDialogOpen(false);
      setUserData({
        password: "",
        name: "",
        phone: "",
        role: "worker",
        watch_group: "A"
      });
      if (onUserCreated) {
        await onUserCreated();
      }
      // Force page reload to show new user
      setTimeout(() => window.location.reload(), 1000);
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to create user");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
      <DialogTrigger asChild>
        <Button data-testid="create-user-btn">
          <UserPlus className="w-4 h-4 mr-2" />
          Create User
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create New User</DialogTitle>
          <DialogDescription>Add a new employee to the system</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Full Name</Label>
            <Input
              placeholder="John Doe"
              value={userData.name}
              onChange={(e) => setUserData({ ...userData, name: e.target.value })}
              required
              data-testid="user-name-input"
            />
            {userData.name && (
              <p className="text-xs text-muted-foreground">
                Email will be: {generateEmail(userData.name)}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label>Password</Label>
            <Input
              type="password"
              placeholder="Password"
              value={userData.password}
              onChange={(e) => setUserData({ ...userData, password: e.target.value })}
              required
              data-testid="user-password-input"
            />
          </div>
          <div className="space-y-2">
            <Label>Phone (Optional)</Label>
            <Input
              type="tel"
              placeholder="+1234567890"
              value={userData.phone}
              onChange={(e) => setUserData({ ...userData, phone: e.target.value })}
              data-testid="user-phone-input"
            />
          </div>
          <div className="space-y-2">
            <Label>Role</Label>
            <Select value={userData.role} onValueChange={(value) => setUserData({ ...userData, role: value })}>
              <SelectTrigger data-testid="user-role-select">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="worker">Worker</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {userData.role === "worker" && (
            <div className="space-y-2">
              <Label>Watch Group</Label>
              <Select value={userData.watch_group} onValueChange={(value) => setUserData({ ...userData, watch_group: value })}>
                <SelectTrigger data-testid="user-watch-group-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WATCH_GROUPS.map(group => (
                    <SelectItem key={group} value={group}>{group} Watch</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <Button type="submit" className="w-full" disabled={loading} data-testid="submit-user-btn">
            Create User
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
