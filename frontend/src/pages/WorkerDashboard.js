import { useState, useEffect } from "react";
import axios from "axios";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { toast } from "sonner";
import { Clock, CheckCircle, Trophy, Medal } from "lucide-react";
import PrivateMessaging from "../components/PrivateMessaging";
import RoasterManagement from "../components/RoasterManagement";
import AchievementManagement from "../components/AchievementManagement";
import RequestsTab from "../components/RequestsTab";
import PendingRequestsCards from "../components/PendingRequestsCards";
import ActiveBroadcasts from "../components/ActiveBroadcasts";
import DashboardLayout from "../components/DashboardLayout";
import TimeDisplay from "../components/TimeDisplay";
import LogsSection from "../components/LogsSection";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

export default function WorkerDashboard({ user, token, onLogout }) {
  const [activeShift, setActiveShift] = useState(null);
  const [shifts, setShifts] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [messages, setMessages] = useState([]);
  const [errors, setErrors] = useState([]);
  const [performance, setPerformance] = useState(null);
  const [shiftSwaps, setShiftSwaps] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [onDutyData, setOnDutyData] = useState(null);
  const [performanceRanking, setPerformanceRanking] = useState(null);
  const [activeSection, setActiveSection] = useState("dashboard");

  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [activeShiftRes, shiftsRes, tasksRes, messagesRes, errorsRes, performanceRes, swapsRes, workersRes, allUsersRes, onDutyRes, rankingRes] = await Promise.all([
        axios.get(`${API}/shifts/active`, config),
        axios.get(`${API}/shifts/my-shifts`, config),
        axios.get(`${API}/tasks/my-tasks`, config),
        axios.get(`${API}/messages`, config),
        axios.get(`${API}/errors/user/${user.id}`, config),
        axios.get(`${API}/performance`, config),
        axios.get(`${API}/shift-swaps`, config),
        axios.get(`${API}/users/workers`, config).catch(() => ({ data: [] })),
        axios.get(`${API}/users/all`, config).catch(() => ({ data: [] })),
        axios.get(`${API}/shifts/on-duty`, config),
        axios.get(`${API}/performance/ranking`, config)
      ]);
      setActiveShift(activeShiftRes.data);
      setShifts(shiftsRes.data);
      setTasks(tasksRes.data);
      setMessages(messagesRes.data);
      setErrors(errorsRes.data);
      setPerformance(performanceRes.data[0] || null);
      setShiftSwaps(swapsRes.data);
      setWorkers(workersRes.data || []);
      setAllUsers(allUsersRes.data || []);
      setOnDutyData(onDutyRes.data);
      setPerformanceRanking(rankingRes.data);
    } catch (error) {
      console.error("Error fetching data:", error);
    }
  };

  const handleTaskUpdate = async (taskId, status) => {
    try {
      await axios.put(`${API}/tasks/${taskId}`, { status }, config);
      toast.success("Task updated!");
      fetchData();
    } catch (error) {
      toast.error("Failed to update task");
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

  // Dashboard content (main overview)
  const DashboardContent = () => (
    <div className="space-y-6">
      {/* Time Display - Muscat and UTC */}
      <TimeDisplay />

      {/* Stats Grid */}
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-3">
        {/* Active Shifts Card */}
        <Card data-testid="active-shifts-card" className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Clock className="w-4 h-4" />
              Active Shifts ({onDutyData?.shift_name || "Loading..."})
            </CardTitle>
            {onDutyData && (
              <CardDescription>
                Muscat Time: {onDutyData.muscat_time} • {onDutyData.roster_date}
              </CardDescription>
            )}
          </CardHeader>
          <CardContent>
            {onDutyData ? (
              <div>
                <div className="text-2xl font-bold mb-3">{onDutyData.on_duty_count} On Duty</div>
                {onDutyData.workers.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {onDutyData.workers.map((employee, idx) => (
                      <Badge key={idx} variant={employee.user_id === user.id ? "default" : "secondary"} className="text-sm">
                        {employee.display_name || employee.user_name} ({employee.watch_group})
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No employees on roster for this shift</p>
                )}
              </div>
            ) : (
              <p className="text-muted-foreground">Loading shift data...</p>
            )}
          </CardContent>
        </Card>

        {/* Performance Card */}
        {performance && (
          <Card className="border-l-4" style={{ borderLeftColor: performance.grade === 'A' ? '#22c55e' : '#3b82f6' }} data-testid="performance-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Trophy className="w-5 h-5" />
                Your Performance
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-3xl font-bold">{performance.grade}</p>
                  <p className="text-sm text-muted-foreground">Current Grade</p>
                </div>
                <div className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center text-white text-xl sm:text-2xl font-bold grade-badge ${getGradeColor(performance.grade)}`}>
                  {performance.grade}
                </div>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total Points:</span>
                  <span className="font-semibold">{performance.total_points?.toFixed(0) || 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Errors:</span>
                  <span className="font-semibold">{performance.error_count}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Achievements:</span>
                  <span className="font-semibold">{performance.achievement_count || 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Attendance:</span>
                  <span className="font-semibold">{performance.attendance_rate.toFixed(1)}%</span>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Performance Ranking */}
      {performanceRanking && performanceRanking.rankings && performanceRanking.rankings.length > 0 && (
        <Card data-testid="performance-ranking-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Medal className="w-5 h-5" />
              Performance Ranking ({performanceRanking.month})
            </CardTitle>
            <CardDescription>See where you stand this month</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {performanceRanking.rankings.slice(0, 5).map((worker) => (
                <div key={worker.user_id} className={`flex items-center justify-between p-3 rounded-lg gap-3 ${worker.user_id === user.id ? 'bg-primary/10 border border-primary' : 'bg-secondary/50'}`}>
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-sm flex-shrink-0 ${
                      worker.rank === 1 ? 'bg-yellow-500' : 
                      worker.rank === 2 ? 'bg-gray-400' : 
                      worker.rank === 3 ? 'bg-amber-600' : 'bg-muted-foreground'
                    }`}>
                      {worker.rank}
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium truncate">{worker.user_name} {worker.user_id === user.id && "(You)"}</p>
                      <p className="text-xs text-muted-foreground">
                        Points: {worker.total_points?.toFixed(0) || 0} | Errors: {worker.error_count}
                      </p>
                    </div>
                  </div>
                  <Badge variant="secondary" className={getGradeColor(worker.grade) + ' text-white flex-shrink-0'}>
                    {worker.grade}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Active Broadcasts */}
      <ActiveBroadcasts token={token} />

      {/* Logs Section */}
      <LogsSection user={user} token={token} />

      {/* Pending Requests */}
      <PendingRequestsCards user={user} token={token} />
    </div>
  );

  // Tasks content
  const TasksContent = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight">My Tasks</h2>
      </div>
      <div className="grid gap-4">
        {tasks.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-muted-foreground">
              No tasks assigned
            </CardContent>
          </Card>
        ) : (
          tasks.map((task) => (
            <Card key={task.id} className="task-item" data-testid={`task-item-${task.id}`}>
              <CardHeader className="pb-2">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="text-lg">{task.title}</CardTitle>
                    <CardDescription>{task.description}</CardDescription>
                  </div>
                  <Badge variant={task.status === 'completed' ? 'default' : 'secondary'} className="self-start">
                    {task.status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                {task.due_date && (
                  <p className="text-sm text-muted-foreground mb-4">
                    Due: {formatDateTime(task.due_date)}
                  </p>
                )}
                {task.status !== 'completed' && (
                  <div className="flex flex-wrap gap-2">
                    <Button 
                      size="sm" 
                      onClick={() => handleTaskUpdate(task.id, 'in_progress')}
                      disabled={task.status === 'in_progress'}
                      data-testid={`task-progress-btn-${task.id}`}
                    >
                      Start
                    </Button>
                    <Button 
                      size="sm" 
                      variant="outline" 
                      onClick={() => handleTaskUpdate(task.id, 'completed')}
                      data-testid={`task-complete-btn-${task.id}`}
                    >
                      <CheckCircle className="w-4 h-4 mr-2" />
                      Complete
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );

  // Shifts content
  const ShiftsContent = () => (
    <div className="space-y-4">
      <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Shift History</h2>
      <div className="grid gap-4">
        {shifts.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-muted-foreground">
              No shift history yet
            </CardContent>
          </Card>
        ) : (
          shifts.map((shift) => (
            <Card key={shift.id} data-testid={`shift-${shift.id}`}>
              <CardContent className="p-4 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold">Clock In: {formatDateTime(shift.clock_in)}</p>
                    {shift.clock_out && (
                      <p className="text-sm text-muted-foreground">Clock Out: {formatDateTime(shift.clock_out)}</p>
                    )}
                  </div>
                  <Badge variant={shift.status === 'completed' ? 'default' : 'secondary'} className="self-start sm:self-center">
                    {shift.status}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );

  // Render the active section content
  const renderContent = () => {
    switch (activeSection) {
      case "dashboard":
        return <DashboardContent />;
      case "tasks":
        return <TasksContent />;
      case "private":
        return <PrivateMessaging user={user} token={token} workers={allUsers} />;
      case "roaster":
        return <RoasterManagement user={user} token={token} workers={workers} />;
      case "shifts":
        return <ShiftsContent />;
      case "requests":
        return <RequestsTab user={user} token={token} />;
      case "achievements":
        return <AchievementManagement user={user} token={token} />;
      default:
        return <DashboardContent />;
    }
  };

  return (
    <DashboardLayout
      user={user}
      onLogout={onLogout}
      onRefresh={fetchData}
      activeSection={activeSection}
      setActiveSection={setActiveSection}
    >
      {renderContent()}
    </DashboardLayout>
  );
}
