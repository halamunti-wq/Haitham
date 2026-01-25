import { useState, useEffect } from "react";
import axios from "axios";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";
import { Label } from "./ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";
import { Badge } from "./ui/badge";
import { Radio, CheckCircle, XCircle, AlertCircle } from "lucide-react";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

export default function EmployeeBroadcasts({ user, token }) {
  const [broadcasts, setBroadcasts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [content, setContent] = useState("");

  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };

  useEffect(() => {
    fetchBroadcasts();
  }, []);

  const fetchBroadcasts = async () => {
    try {
      const response = await axios.get(`${API}/broadcasts/employee`, config);
      setBroadcasts(response.data);
    } catch (error) {
      console.error("Error fetching broadcasts:", error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await axios.post(`${API}/broadcasts/employee`, { content }, config);
      toast.success("Broadcast request submitted! Waiting for admin approval.");
      setDialogOpen(false);
      setContent("");
      fetchBroadcasts();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to submit broadcast");
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (broadcastId, status, notes = "") => {
    try {
      await axios.put(`${API}/broadcasts/employee/${broadcastId}/approve`, { status, admin_notes: notes }, config);
      toast.success(`Broadcast ${status}!`);
      fetchBroadcasts();
    } catch (error) {
      toast.error("Failed to update broadcast");
    }
  };

  const formatDateTime = (dateString) => {
    return new Date(dateString).toLocaleString();
  };

  const getStatusBadge = (status) => {
    const variants = {
      pending: { variant: "secondary", icon: AlertCircle, color: "text-yellow-500" },
      approved: { variant: "default", icon: CheckCircle, color: "text-green-500" },
      rejected: { variant: "destructive", icon: XCircle, color: "text-red-500" }
    };
    return variants[status] || variants.pending;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold tracking-tight">Employee Broadcast Requests</h2>
        {user.role === "worker" && (
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button data-testid="request-broadcast-btn">
                <Radio className="w-4 h-4 mr-2" />
                Request Broadcast
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Request Broadcast</DialogTitle>
                <DialogDescription>Submit a message for admin approval to broadcast to all employees</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label>Message</Label>
                  <Textarea
                    placeholder="Type your message..."
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    required
                    rows={5}
                    data-testid="broadcast-content-input"
                  />
                </div>
                <Button type="submit" className="w-full" disabled={loading} data-testid="submit-broadcast-request-btn">
                  Submit for Approval
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {user.role === "admin" && (
        <div>
          <h3 className="text-lg font-semibold mb-3">Pending Requests</h3>
          <div className="grid gap-4 mb-8">
            {broadcasts.filter(b => b.status === "pending").length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center text-muted-foreground">
                  No pending broadcast requests
                </CardContent>
              </Card>
            ) : (
              broadcasts.filter(b => b.status === "pending").map((broadcast) => {
                const statusInfo = getStatusBadge(broadcast.status);
                const Icon = statusInfo.icon;
                return (
                  <Card key={broadcast.id} className="border-l-4 border-yellow-500" data-testid={`broadcast-pending-${broadcast.id}`}>
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <div>
                          <CardTitle className="flex items-center gap-2">
                            <Icon className={`w-5 h-5 ${statusInfo.color}`} />
                            From {broadcast.from_employee_name}
                          </CardTitle>
                          <CardDescription>{formatDateTime(broadcast.created_at)}</CardDescription>
                        </div>
                        <Badge variant={statusInfo.variant}>{broadcast.status}</Badge>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <p className="leading-relaxed mb-4">{broadcast.content}</p>
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => handleApprove(broadcast.id, "approved")} data-testid={`approve-broadcast-${broadcast.id}`}>
                          <CheckCircle className="w-4 h-4 mr-2" />
                          Approve & Broadcast
                        </Button>
                        <Button size="sm" variant="destructive" onClick={() => handleApprove(broadcast.id, "rejected")} data-testid={`reject-broadcast-${broadcast.id}`}>
                          <XCircle className="w-4 h-4 mr-2" />
                          Reject
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        </div>
      )}

      <div>
        <h3 className="text-lg font-semibold mb-3">{user.role === "admin" ? "Processed Requests" : "My Broadcast Requests"}</h3>
        <div className="grid gap-4">
          {broadcasts.filter(b => b.status !== "pending").length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No processed broadcasts
              </CardContent>
            </Card>
          ) : (
            broadcasts.filter(b => b.status !== "pending").map((broadcast) => {
              const statusInfo = getStatusBadge(broadcast.status);
              const Icon = statusInfo.icon;
              return (
                <Card key={broadcast.id} data-testid={`broadcast-${broadcast.id}`}>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="flex items-center gap-2">
                          <Icon className={`w-5 h-5 ${statusInfo.color}`} />
                          {user.role === "admin" ? `From ${broadcast.from_employee_name}` : "Your Broadcast"}
                        </CardTitle>
                        <CardDescription>{formatDateTime(broadcast.created_at)}</CardDescription>
                      </div>
                      <Badge variant={statusInfo.variant}>{broadcast.status}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="leading-relaxed">{broadcast.content}</p>
                    {broadcast.admin_notes && (
                      <p className="text-sm text-muted-foreground mt-2">Admin: {broadcast.admin_notes}</p>
                    )}
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}