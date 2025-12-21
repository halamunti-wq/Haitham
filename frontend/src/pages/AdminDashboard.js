import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { toast } from "sonner";
import { Trophy, MessageSquare, AlertTriangle, Users, ClipboardList, LogOut, UserCircle, RefreshCw, Send, CheckCircle, XCircle, Edit, Trash2 } from "lucide-react";
import PrivateMessaging from "../components/PrivateMessaging";
import RoasterManagement from "../components/RoasterManagement";
import AchievementManagement from "../components/AchievementManagement";
import EmployeeBroadcasts from "../components/EmployeeBroadcasts";
import UserManagement from "../components/UserManagement";
import ShiftSwapManagement from "../components/ShiftSwapManagement";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function AdminDashboard({ user, token, onLogout }) {
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [errors, setErrors] = useState([]);
  const [messages, setMessages] = useState([]);
  const [performance, setPerformance] = useState([]);
  const [employeeOfMonth, setEmployeeOfMonth] = useState(null);
  const [shiftSwaps, setShiftSwaps] = useState([]);
  const [loading, setLoading] = useState(false);

  const [messageDialog, setMessageDialog] = useState(false);
  const [messageContent, setMessageContent] = useState("");

  const [errorDialog, setErrorDialog] = useState(false);
  const [errorData, setErrorData] = useState({ user_id: "", description: "", severity: "medium" });

  const [taskDialog, setTaskDialog] = useState(false);
  const [taskData, setTaskData] = useState({ assigned_to: "", title: "", description: "", due_date: "" });

  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [usersRes, shiftsRes, tasksRes, errorsRes, messagesRes, performanceRes, eotmRes, swapsRes] = await Promise.all([
        axios.get(`${API}/users`, config),
        axios.get(`${API}/shifts/all`, config),
        axios.get(`${API}/tasks`, config),
        axios.get(`${API}/errors`, config),
        axios.get(`${API}/messages`, config),
        axios.get(`${API}/performance`, config),
        axios.get(`${API}/performance/employee-of-month`, config),
        axios.get(`${API}/shift-swaps`, config)
      ]);
      setUsers(usersRes.data.filter(u => u.role === 'worker'));
      setShifts(shiftsRes.data);
      setTasks(tasksRes.data);
      setErrors(errorsRes.data);
      setMessages(messagesRes.data);
      setPerformance(performanceRes.data);
      setEmployeeOfMonth(eotmRes.data);
      setShiftSwaps(swapsRes.data);
    } catch (error) {
      console.error("Error fetching data:", error);
    }
  };

  const handleBroadcastMessage = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await axios.post(`${API}/messages`, { content: messageContent }, config);
      toast.success("Message broadcasted!");
      setMessageDialog(false);
      setMessageContent("");
      fetchData();
    } catch (error) {
      toast.error("Failed to send message");
    } finally {
      setLoading(false);
    }
  };

  const handleCreateError = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await axios.post(`${API}/errors`, errorData, config);
      toast.success("Error recorded!");
      setErrorDialog(false);
      setErrorData({ user_id: "", description: "", severity: "medium" });
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to create error");
    } finally {
      setLoading(false);
    }
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const taskPayload = {
        ...taskData,
        due_date: taskData.due_date || null
      };
      await axios.post(`${API}/tasks`, taskPayload, config);
      toast.success("Task assigned!");
      setTaskDialog(false);
      setTaskData({ assigned_to: "", title: "", description: "", due_date: "" });
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to create task");
    } finally {
      setLoading(false);
    }
  };

  const handleCalculatePerformance = async () => {
    setLoading(true);
    try {
      await axios.get(`${API}/performance/calculate`, config);
      toast.success("Performance calculated!");
      fetchData();
    } catch (error) {
      toast.error("Failed to calculate performance");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteError = async (errorId) => {
    if (!window.confirm("Are you sure you want to delete this error record?")) return;
    try {
      await axios.delete(`${API}/errors/${errorId}`, config);
      toast.success("Error deleted!");
      fetchData();
    } catch (error) {
      toast.error("Failed to delete error");
    }
  };

  const handleApproveSwap = async (swapId, status, notes) => {
    setLoading(true);
    try {
      await axios.put(`${API}/shift-swaps/${swapId}/approve`, { status, admin_notes: notes || "" }, config);
      toast.success(`Shift swap ${status}!`);
      fetchData();
    } catch (error) {
      toast.error("Failed to update shift swap");
    } finally {
      setLoading(false);
    }
  };

  const getGradeColor = (grade) => {
    const colors = {
      A: "bg-green-500",
      B: "bg-blue-500",
      C: "bg-yellow-500",
      D: "bg-orange-500",
      F: "bg-red-500"
    };
    return colors[grade] || "bg-gray-500";
  };

  const formatDateTime = (dateString) => {
    return new Date(dateString).toLocaleString();
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 backdrop-blur-xl bg-background/80 border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <img 
              src="https://images.unsplash.com/photo-1729830375022-b0248100c501?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2Nzh8MHwxfHNlYXJjaHwyfHxtb2Rlcm4lMjBtaW5pbWFsaXN0JTIwY29tcGFueSUyMGxvZ28lMjBnZW9tZXRyaWN8ZW58MHx8fHwxNzY1NzgzMjMwfDA&ixlib=rb-4.1.0&q=85"
              alt="Company Logo"
              className="w-12 h-12 rounded-full object-cover"
              data-testid="admin-logo"
            />
            <div>
              <h1 className="text-2xl font-bold tracking-tight">ShiftFlow Admin</h1>
              <p className="text-sm text-muted-foreground">Welcome, {user.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="sm" onClick={fetchData} data-testid="admin-refresh-btn">
              <RefreshCw className="w-4 h-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => navigate('/profile')} data-testid="admin-profile-btn">
              <UserCircle className="w-4 h-4 mr-2" />
              Profile
            </Button>
            <Button variant="ghost" size="sm" onClick={onLogout} data-testid="admin-logout-btn">
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4 mb-8">
          <Card data-testid="stat-workers">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Workers</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{users.length}</div>
            </CardContent>
          </Card>

          <Card data-testid="stat-active-shifts">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Active Shifts</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{shifts.filter(s => s.status === 'active').length}</div>
            </CardContent>
          </Card>

          <Card data-testid="stat-pending-tasks">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Pending Tasks</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{tasks.filter(t => t.status === 'pending').length}</div>
            </CardContent>
          </Card>

          <Card data-testid="stat-total-errors">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Errors</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{errors.length}</div>
            </CardContent>
          </Card>
        </div>

        {employeeOfMonth && (
          <Card className="mb-8 employee-of-month-card" data-testid="employee-of-month-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-2xl">
                <Trophy className="w-6 h-6" />
                Employee of the Month
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-6">
                <div className={`w-20 h-20 rounded-full flex items-center justify-center text-white text-3xl font-bold ${getGradeColor(employeeOfMonth.grade)}`}>
                  {employeeOfMonth.grade}
                </div>
                <div>
                  <h3 className="text-2xl font-bold">{employeeOfMonth.user_name}</h3>
                  <p className="text-lg">Grade: {employeeOfMonth.grade} | Errors: {employeeOfMonth.error_count}</p>
                  <p className="text-sm">Attendance: {employeeOfMonth.attendance_rate.toFixed(1)}%</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        <Tabs defaultValue="users" className="w-full">
          <TabsList className="grid w-full grid-cols-5 lg:grid-cols-10">
            <TabsTrigger value="users" data-testid="admin-users-tab">Users</TabsTrigger>
            <TabsTrigger value="tasks" data-testid="admin-tasks-tab">Tasks</TabsTrigger>
            <TabsTrigger value="errors" data-testid="admin-errors-tab">Errors</TabsTrigger>
            <TabsTrigger value="messages" data-testid="admin-messages-tab">Broadcast</TabsTrigger>
            <TabsTrigger value="private" data-testid="admin-private-tab">Private</TabsTrigger>
            <TabsTrigger value="roaster" data-testid="admin-roaster-tab">Roaster</TabsTrigger>
            <TabsTrigger value="swaps" data-testid="admin-swaps-tab">Swaps</TabsTrigger>
            <TabsTrigger value="broadcasts" data-testid="admin-broadcasts-tab">Requests</TabsTrigger>
            <TabsTrigger value="achievements" data-testid="admin-achievements-tab">Awards</TabsTrigger>
            <TabsTrigger value="performance" data-testid="admin-performance-tab">Performance</TabsTrigger>
          </TabsList>

          <TabsContent value="users" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold tracking-tight">Workers</h2>
              <UserCreation token={token} onUserCreated={fetchData} />
            </div>
            <div className="grid gap-4">
              {users.map((worker) => (
                <Card key={worker.id} data-testid={`worker-${worker.id}`}>
                  <CardHeader>
                    <CardTitle>{worker.name}</CardTitle>
                    <CardDescription>{worker.email}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="text-sm text-muted-foreground">
                      <p>ID: {worker.id}</p>
                      <p>Joined: {formatDateTime(worker.created_at)}</p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="tasks" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold tracking-tight">Tasks</h2>
              <Dialog open={taskDialog} onOpenChange={setTaskDialog}>
                <DialogTrigger asChild>
                  <Button data-testid="create-task-btn">
                    <ClipboardList className="w-4 h-4 mr-2" />
                    Assign Task
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Assign New Task</DialogTitle>
                    <DialogDescription>Assign a task to a worker</DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleCreateTask} className="space-y-4">
                    <div className="space-y-2">
                      <Label>Worker</Label>
                      <Select value={taskData.assigned_to} onValueChange={(value) => setTaskData({ ...taskData, assigned_to: value })}>
                        <SelectTrigger data-testid="task-worker-select">
                          <SelectValue placeholder="Select worker" />
                        </SelectTrigger>
                        <SelectContent>
                          {users.map((worker) => (
                            <SelectItem key={worker.id} value={worker.id}>{worker.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Title</Label>
                      <Input
                        placeholder="Task title"
                        value={taskData.title}
                        onChange={(e) => setTaskData({ ...taskData, title: e.target.value })}
                        required
                        data-testid="task-title-input"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Description</Label>
                      <Textarea
                        placeholder="Task description"
                        value={taskData.description}
                        onChange={(e) => setTaskData({ ...taskData, description: e.target.value })}
                        required
                        data-testid="task-description-input"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Due Date (Optional)</Label>
                      <Input
                        type="datetime-local"
                        value={taskData.due_date}
                        onChange={(e) => setTaskData({ ...taskData, due_date: e.target.value })}
                        data-testid="task-due-date-input"
                      />
                    </div>
                    <Button type="submit" className="w-full" disabled={loading} data-testid="submit-task-btn">
                      Assign Task
                    </Button>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
            <div className="grid gap-4">
              {tasks.map((task) => (
                <Card key={task.id} data-testid={`task-${task.id}`}>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle>{task.title}</CardTitle>
                        <CardDescription>Assigned to: {task.assigned_to_name}</CardDescription>
                      </div>
                      <Badge variant={task.status === 'completed' ? 'default' : 'secondary'}>
                        {task.status}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm">{task.description}</p>
                    {task.due_date && (
                      <p className="text-sm text-muted-foreground mt-2">Due: {formatDateTime(task.due_date)}</p>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="errors" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold tracking-tight">Error Records</h2>
              <Dialog open={errorDialog} onOpenChange={setErrorDialog}>
                <DialogTrigger asChild>
                  <Button data-testid="create-error-btn">
                    <AlertTriangle className="w-4 h-4 mr-2" />
                    Record Error
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Record Error</DialogTitle>
                    <DialogDescription>Document an error made by a worker</DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleCreateError} className="space-y-4">
                    <div className="space-y-2">
                      <Label>Worker</Label>
                      <Select value={errorData.user_id} onValueChange={(value) => setErrorData({ ...errorData, user_id: value })}>
                        <SelectTrigger data-testid="error-worker-select">
                          <SelectValue placeholder="Select worker" />
                        </SelectTrigger>
                        <SelectContent>
                          {users.map((worker) => (
                            <SelectItem key={worker.id} value={worker.id}>{worker.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Severity</Label>
                      <Select value={errorData.severity} onValueChange={(value) => setErrorData({ ...errorData, severity: value })}>
                        <SelectTrigger data-testid="error-severity-select">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="low">Low</SelectItem>
                          <SelectItem value="medium">Medium</SelectItem>
                          <SelectItem value="high">High</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Description</Label>
                      <Textarea
                        placeholder="Describe the error"
                        value={errorData.description}
                        onChange={(e) => setErrorData({ ...errorData, description: e.target.value })}
                        required
                        data-testid="error-description-input"
                      />
                    </div>
                    <Button type="submit" className="w-full" disabled={loading} data-testid="submit-error-btn">
                      Record Error
                    </Button>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
            <div className="grid gap-4">
              {errors.map((error) => (
                <Card key={error.id} className="border-l-4" style={{ borderLeftColor: error.severity === 'high' ? '#ef4444' : error.severity === 'medium' ? '#f59e0b' : '#3b82f6' }} data-testid={`error-${error.id}`}>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle>{error.user_name}</CardTitle>
                        <CardDescription>By {error.admin_name} on {formatDateTime(error.created_at)}</CardDescription>
                      </div>
                      <Badge variant={error.severity === 'high' ? 'destructive' : 'secondary'}>
                        {error.severity}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm mb-4">{error.description}</p>
                    <Button size="sm" variant="destructive" onClick={() => handleDeleteError(error.id)} data-testid={`delete-error-${error.id}`}>
                      <Trash2 className="w-4 h-4 mr-2" />
                      Delete
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="messages" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold tracking-tight">Broadcast Messages</h2>
              <Dialog open={messageDialog} onOpenChange={setMessageDialog}>
                <DialogTrigger asChild>
                  <Button data-testid="broadcast-message-btn">
                    <Send className="w-4 h-4 mr-2" />
                    Broadcast
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Broadcast Message</DialogTitle>
                    <DialogDescription>Send a message to all workers</DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleBroadcastMessage} className="space-y-4">
                    <div className="space-y-2">
                      <Label>Message</Label>
                      <Textarea
                        placeholder="Type your message..."
                        value={messageContent}
                        onChange={(e) => setMessageContent(e.target.value)}
                        required
                        rows={5}
                        data-testid="message-content-input"
                      />
                    </div>
                    <Button type="submit" className="w-full" disabled={loading} data-testid="submit-broadcast-btn">
                      Send Message
                    </Button>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
            <div className="grid gap-4">
              {messages.map((message) => (
                <Card key={message.id} data-testid={`admin-message-${message.id}`}>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <MessageSquare className="w-5 h-5 text-primary" />
                      <CardTitle className="text-lg">Sent by {message.from_admin_name}</CardTitle>
                    </div>
                    <CardDescription>{formatDateTime(message.broadcast_time)}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="leading-relaxed">{message.content}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="swaps" className="space-y-4">
            <h2 className="text-2xl font-bold tracking-tight">Shift Swap Requests</h2>
            <div className="grid gap-4">
              {shiftSwaps.filter(s => s.status === 'pending').length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center text-muted-foreground">
                    No pending shift swap requests
                  </CardContent>
                </Card>
              ) : (
                shiftSwaps.filter(s => s.status === 'pending').map((swap) => (
                  <Card key={swap.id} data-testid={`swap-request-${swap.id}`}>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-lg">
                          {swap.requester_name} → {swap.target_name}
                        </CardTitle>
                        <Badge variant="secondary">{swap.status}</Badge>
                      </div>
                      <CardDescription>Shift Date: {formatDateTime(swap.shift_date)}</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm mb-4">{swap.reason}</p>
                      <div className="flex gap-2">
                        <Button 
                          size="sm" 
                          onClick={() => handleApproveSwap(swap.id, 'approved', 'Approved')}
                          disabled={loading}
                          data-testid={`approve-swap-${swap.id}`}
                        >
                          <CheckCircle className="w-4 h-4 mr-2" />
                          Approve
                        </Button>
                        <Button 
                          size="sm" 
                          variant="destructive" 
                          onClick={() => handleApproveSwap(swap.id, 'rejected', 'Rejected')}
                          disabled={loading}
                          data-testid={`reject-swap-${swap.id}`}
                        >
                          <XCircle className="w-4 h-4 mr-2" />
                          Reject
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>

            <h3 className="text-xl font-bold mt-8">Processed Requests</h3>
            <div className="grid gap-4">
              {shiftSwaps.filter(s => s.status !== 'pending').map((swap) => (
                <Card key={swap.id} data-testid={`swap-processed-${swap.id}`}>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg">
                        {swap.requester_name} → {swap.target_name}
                      </CardTitle>
                      <Badge variant={swap.status === 'approved' ? 'default' : 'destructive'}>
                        {swap.status}
                      </Badge>
                    </div>
                    <CardDescription>Shift Date: {formatDateTime(swap.shift_date)}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm">{swap.reason}</p>
                    {swap.admin_notes && (
                      <p className="text-sm text-muted-foreground mt-2">Admin: {swap.admin_notes}</p>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="performance" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold tracking-tight">Worker Performance</h2>
              <Button onClick={handleCalculatePerformance} disabled={loading} data-testid="calculate-performance-btn">
                <RefreshCw className="w-4 h-4 mr-2" />
                Calculate Performance
              </Button>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {performance.map((perf) => (
                <Card key={perf.user_id} data-testid={`performance-${perf.user_id}`}>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle>{perf.user_name}</CardTitle>
                      <div className={`w-12 h-12 rounded-full flex items-center justify-center text-white text-xl font-bold grade-badge ${getGradeColor(perf.grade)}`}>
                        {perf.grade}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Grade:</span>
                        <span className="font-semibold">{perf.grade}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Errors:</span>
                        <span className="font-semibold">{perf.error_count}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Attendance:</span>
                        <span className="font-semibold">{perf.attendance_rate.toFixed(1)}%</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="private" className="space-y-4">
            <PrivateMessaging user={user} token={token} workers={users} />
          </TabsContent>

          <TabsContent value="roaster" className="space-y-4">
            <RoasterManagement user={user} token={token} workers={users} />
          </TabsContent>

          <TabsContent value="broadcasts" className="space-y-4">
            <EmployeeBroadcasts user={user} token={token} />
          </TabsContent>

          <TabsContent value="achievements" className="space-y-4">
            <AchievementManagement user={user} token={token} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}