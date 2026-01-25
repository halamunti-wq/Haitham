import { useState, useEffect } from "react";
import axios from "axios";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "./ui/dialog";
import { Badge } from "./ui/badge";
import { Calendar, CheckCircle, XCircle, Clock, ClipboardList, Trash2, Edit, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

export default function ShiftSwapManagement({ user, token, workers, onUpdate }) {
  const [shiftSwaps, setShiftSwaps] = useState([]);
  const [loading, setLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [swapData, setSwapData] = useState({
    target_id: "",
    shift_date: "",
    shift_type: "M",
    reason: ""
  });

  // Edit and Delete dialogs
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedSwap, setSelectedSwap] = useState(null);
  const [editData, setEditData] = useState({
    shift_date: "",
    shift_type: "",
    reason: "",
    status: "",
    admin_notes: ""
  });

  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };

  useEffect(() => {
    fetchSwaps();
  }, []);

  const fetchSwaps = async () => {
    try {
      const response = await axios.get(`${API}/shift-swaps`, config);
      setShiftSwaps(response.data);
    } catch (error) {
      console.error("Error fetching swaps:", error);
    }
  };

  const handleSubmitSwap = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await axios.post(`${API}/shift-swaps`, swapData, config);
      toast.success("Shift swap request submitted!");
      setDialogOpen(false);
      setSwapData({ target_id: "", shift_date: "", shift_type: "M", reason: "" });
      fetchSwaps();
      if (onUpdate) onUpdate();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to request shift swap");
    } finally {
      setLoading(false);
    }
  };

  const handleWorkerApproval = async (swapId, approved) => {
    try {
      await axios.put(`${API}/shift-swaps/${swapId}/worker-approve`, { approved }, config);
      toast.success(approved ? "Swap approved!" : "Swap rejected");
      fetchSwaps();
      if (onUpdate) onUpdate();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to process swap");
    }
  };

  const handleAdminApproval = async (swapId, status, notes = "") => {
    try {
      await axios.put(`${API}/shift-swaps/${swapId}/admin-approve`, { status, admin_notes: notes }, config);
      toast.success(`Swap ${status}!`);
      fetchSwaps();
      if (onUpdate) onUpdate();
    } catch (error) {
      toast.error("Failed to process swap");
    }
  };

  // Open edit dialog
  const openEditDialog = (swap) => {
    setSelectedSwap(swap);
    setEditData({
      shift_date: swap.shift_date || "",
      shift_type: swap.shift_type || "M",
      reason: swap.reason || "",
      status: swap.status || "",
      admin_notes: swap.admin_notes || ""
    });
    setEditDialogOpen(true);
  };

  // Open delete dialog
  const openDeleteDialog = (swap) => {
    setSelectedSwap(swap);
    setDeleteDialogOpen(true);
  };

  // Handle edit submit
  const handleEditSwap = async () => {
    if (!selectedSwap) return;
    setLoading(true);
    try {
      await axios.put(`${API}/shift-swaps/${selectedSwap.id}`, editData, config);
      toast.success("Swap updated successfully!");
      setEditDialogOpen(false);
      setSelectedSwap(null);
      fetchSwaps();
      if (onUpdate) onUpdate();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to update swap");
    } finally {
      setLoading(false);
    }
  };

  // Handle delete
  const handleDeleteSwap = async () => {
    if (!selectedSwap) return;
    setLoading(true);
    try {
      await axios.delete(`${API}/shift-swaps/${selectedSwap.id}`, config);
      toast.success("Swap deleted successfully!");
      setDeleteDialogOpen(false);
      setSelectedSwap(null);
      fetchSwaps();
      if (onUpdate) onUpdate();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to delete swap");
    } finally {
      setLoading(false);
    }
  };

  const getShiftTypeName = (type) => {
    const types = { M: "Morning", E: "Evening", N: "Night" };
    return types[type] || type;
  };

  const getStatusColor = (status) => {
    const colors = {
      pending_worker: "bg-yellow-500",
      approved_worker: "bg-blue-500",
      rejected_worker: "bg-red-500",
      pending_admin: "bg-orange-500",
      approved: "bg-green-500",
      rejected: "bg-red-500"
    };
    return colors[status] || "bg-gray-500";
  };

  const formatStatus = (status) => {
    return status.replace(/_/g, " ").replace(/\b\w/g, l => l.toUpperCase());
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        {user.role === "worker" && (
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button data-testid="request-swap-btn">
                <Calendar className="w-4 h-4 mr-2" />
                Request Shift Swap
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Request Shift Swap</DialogTitle>
                <DialogDescription>Request to swap your shift with another worker</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmitSwap} className="space-y-4">
                <div className="space-y-2">
                  <Label>Target Worker</Label>
                  <Select value={swapData.target_id} onValueChange={(value) => setSwapData({ ...swapData, target_id: value })}>
                    <SelectTrigger data-testid="swap-target-select">
                      <SelectValue placeholder="Select worker" />
                    </SelectTrigger>
                    <SelectContent>
                      {workers.filter(w => w.id !== user.id).map((worker) => (
                        <SelectItem key={worker.id} value={worker.id}>
                          {worker.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Shift Date</Label>
                  <input
                    type="date"
                    className="w-full h-10 px-3 rounded-md border border-input bg-background"
                    value={swapData.shift_date}
                    onChange={(e) => setSwapData({ ...swapData, shift_date: e.target.value })}
                    required
                    data-testid="swap-date-input"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Shift Type</Label>
                  <Select value={swapData.shift_type} onValueChange={(value) => setSwapData({ ...swapData, shift_type: value })}>
                    <SelectTrigger data-testid="swap-shift-type-select">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="M">Morning</SelectItem>
                      <SelectItem value="E">Evening</SelectItem>
                      <SelectItem value="N">Night</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Reason</Label>
                  <Textarea
                    placeholder="Why do you need to swap?"
                    value={swapData.reason}
                    onChange={(e) => setSwapData({ ...swapData, reason: e.target.value })}
                    required
                    data-testid="swap-reason-input"
                  />
                </div>
                <Button type="submit" className="w-full" disabled={loading} data-testid="submit-swap-btn">
                  Submit Request
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Pending Worker Approval */}
      {user.role === "worker" && shiftSwaps.filter(s => s.target_id === user.id && s.status === "pending_worker").length > 0 && (
        <div>
          <h3 className="text-xl font-semibold mb-3 flex items-center gap-2">
            <Clock className="w-5 h-5 text-yellow-500" />
            Pending Your Approval
          </h3>
          <div className="grid gap-4">
            {shiftSwaps.filter(s => s.target_id === user.id && s.status === "pending_worker").map((swap) => (
              <Card key={swap.id} className="border-l-4 border-yellow-500" data-testid={`swap-pending-approval-${swap.id}`}>
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle>{swap.requester_name} wants to swap with you</CardTitle>
                      <CardDescription>
                        Date: {swap.shift_date} | Shift: {getShiftTypeName(swap.shift_type)}
                      </CardDescription>
                    </div>
                    <Badge className={getStatusColor(swap.status)}>{formatStatus(swap.status)}</Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-sm mb-4">{swap.reason}</p>
                  <div className="flex gap-2">
                    <Button 
                      size="sm" 
                      onClick={() => handleWorkerApproval(swap.id, true)} 
                      data-testid={`approve-worker-swap-${swap.id}`}
                    >
                      <CheckCircle className="w-4 h-4 mr-2" />
                      Approve
                    </Button>
                    <Button 
                      size="sm" 
                      variant="destructive" 
                      onClick={() => handleWorkerApproval(swap.id, false)} 
                      data-testid={`reject-worker-swap-${swap.id}`}
                    >
                      <XCircle className="w-4 h-4 mr-2" />
                      Reject
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Admin Pending Approval */}
      {user.role === "admin" && shiftSwaps.filter(s => s.status === "pending_admin").length > 0 && (
        <div>
          <h3 className="text-xl font-semibold mb-3 flex items-center gap-2">
            <Clock className="w-5 h-5 text-orange-500" />
            Pending Admin Approval
          </h3>
          <div className="grid gap-4">
            {shiftSwaps.filter(s => s.status === "pending_admin").map((swap) => (
              <Card key={swap.id} className="border-l-4 border-orange-500" data-testid={`swap-admin-pending-${swap.id}`}>
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle>{swap.requester_name} → {swap.target_name}</CardTitle>
                      <CardDescription>
                        Date: {swap.shift_date} | Shift: {getShiftTypeName(swap.shift_type)}
                      </CardDescription>
                    </div>
                    <Badge className={getStatusColor(swap.status)}>{formatStatus(swap.status)}</Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-sm mb-4">{swap.reason}</p>
                  <div className="flex gap-2">
                    <Button 
                      size="sm" 
                      onClick={() => handleAdminApproval(swap.id, "approved")} 
                      data-testid={`approve-admin-swap-${swap.id}`}
                    >
                      <CheckCircle className="w-4 h-4 mr-2" />
                      Approve
                    </Button>
                    <Button 
                      size="sm" 
                      variant="destructive" 
                      onClick={() => handleAdminApproval(swap.id, "rejected")} 
                      data-testid={`reject-admin-swap-${swap.id}`}
                    >
                      <XCircle className="w-4 h-4 mr-2" />
                      Reject
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Pending Requests (My pending requests or requests waiting for target worker) */}
      {shiftSwaps.filter(s => 
        (s.requester_id === user.id && (s.status === "pending_worker" || s.status === "pending_admin")) ||
        (user.role === "admin" && s.status === "pending_worker")
      ).length > 0 && (
        <div>
          <h3 className="text-xl font-semibold mb-3 flex items-center gap-2">
            <Clock className="w-5 h-5 text-blue-500" />
            Pending Requests
          </h3>
          <div className="grid gap-4">
            {shiftSwaps.filter(s => 
              (s.requester_id === user.id && (s.status === "pending_worker" || s.status === "pending_admin")) ||
              (user.role === "admin" && s.status === "pending_worker")
            ).map((swap) => (
              <Card key={swap.id} className="border-l-4 border-blue-500" data-testid={`swap-pending-${swap.id}`}>
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle className="text-lg">
                        {swap.requester_name} → {swap.target_name}
                      </CardTitle>
                      <CardDescription>
                        Date: {swap.shift_date} | Shift: {getShiftTypeName(swap.shift_type)}
                      </CardDescription>
                    </div>
                    <Badge className={getStatusColor(swap.status)}>{formatStatus(swap.status)}</Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-sm">{swap.reason}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Approved Requests */}
      {shiftSwaps.filter(s => s.status === "approved" || s.status === "approved_worker").length > 0 && (
        <div>
          <h3 className="text-xl font-semibold mb-3 flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-green-500" />
            Approved Requests
          </h3>
          <div className="grid gap-4">
            {shiftSwaps.filter(s => s.status === "approved" || s.status === "approved_worker").map((swap) => (
              <Card key={swap.id} className="border-l-4 border-green-500" data-testid={`swap-approved-${swap.id}`}>
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle className="text-lg">
                        {swap.requester_name} → {swap.target_name}
                      </CardTitle>
                      <CardDescription>
                        Date: {swap.shift_date} | Shift: {getShiftTypeName(swap.shift_type)}
                      </CardDescription>
                    </div>
                    <Badge className={getStatusColor(swap.status)}>{formatStatus(swap.status)}</Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-sm">{swap.reason}</p>
                  {swap.admin_notes && (
                    <p className="text-sm text-muted-foreground mt-2">Admin Notes: {swap.admin_notes}</p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Full Swap Registry */}
      <div>
        <h3 className="text-xl font-semibold mb-3 flex items-center gap-2">
          <ClipboardList className="w-5 h-5" />
          Full Swap Registry
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="text-left p-3 font-semibold">Requester</th>
                <th className="text-left p-3 font-semibold">Target Worker</th>
                <th className="text-left p-3 font-semibold">Date</th>
                <th className="text-left p-3 font-semibold">Shift</th>
                <th className="text-left p-3 font-semibold">Status</th>
                <th className="text-left p-3 font-semibold">Reason</th>
                {user.role === "admin" && <th className="text-left p-3 font-semibold">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {shiftSwaps.length === 0 ? (
                <tr>
                  <td colSpan={user.role === "admin" ? 7 : 6} className="p-8 text-center text-muted-foreground">
                    No swap requests found
                  </td>
                </tr>
              ) : (
                shiftSwaps.map((swap) => (
                  <tr key={swap.id} className="border-b hover:bg-muted/30" data-testid={`swap-registry-${swap.id}`}>
                    <td className="p-3">{swap.requester_name}</td>
                    <td className="p-3">{swap.target_name}</td>
                    <td className="p-3">{swap.shift_date}</td>
                    <td className="p-3">{getShiftTypeName(swap.shift_type)}</td>
                    <td className="p-3">
                      <Badge className={getStatusColor(swap.status)}>{formatStatus(swap.status)}</Badge>
                    </td>
                    <td className="p-3 max-w-xs truncate">{swap.reason}</td>
                    {user.role === "admin" && (
                      <td className="p-3">
                        <div className="flex gap-2">
                          <Button 
                            size="sm" 
                            variant="outline"
                            onClick={() => openEditDialog(swap)}
                            data-testid={`edit-swap-${swap.id}`}
                          >
                            <Edit className="w-4 h-4" />
                          </Button>
                          <Button 
                            size="sm" 
                            variant="destructive"
                            onClick={() => openDeleteDialog(swap)}
                            data-testid={`delete-swap-${swap.id}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Swap Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Edit className="w-5 h-5" />
              Edit Swap Request
            </DialogTitle>
            <DialogDescription>
              Edit the swap request for {selectedSwap?.requester_name} → {selectedSwap?.target_name}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Shift Date</Label>
              <Input
                type="date"
                value={editData.shift_date}
                onChange={(e) => setEditData({ ...editData, shift_date: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Shift Type</Label>
              <Select value={editData.shift_type} onValueChange={(value) => setEditData({ ...editData, shift_type: value })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="M">Morning</SelectItem>
                  <SelectItem value="E">Evening</SelectItem>
                  <SelectItem value="N">Night</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={editData.status} onValueChange={(value) => setEditData({ ...editData, status: value })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending_worker">Pending Worker</SelectItem>
                  <SelectItem value="approved_worker">Approved by Worker</SelectItem>
                  <SelectItem value="rejected_worker">Rejected by Worker</SelectItem>
                  <SelectItem value="pending_admin">Pending Admin</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Reason</Label>
              <Textarea
                value={editData.reason}
                onChange={(e) => setEditData({ ...editData, reason: e.target.value })}
                rows={2}
              />
            </div>
            <div className="space-y-2">
              <Label>Admin Notes</Label>
              <Textarea
                value={editData.admin_notes}
                onChange={(e) => setEditData({ ...editData, admin_notes: e.target.value })}
                rows={2}
                placeholder="Add admin notes..."
              />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setEditDialogOpen(false)} disabled={loading}>
              Cancel
            </Button>
            <Button onClick={handleEditSwap} disabled={loading}>
              {loading ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Swap Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="w-5 h-5" />
              Delete Swap Request
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to delete the swap request from <strong>{selectedSwap?.requester_name}</strong> to <strong>{selectedSwap?.target_name}</strong>? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)} disabled={loading}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeleteSwap} disabled={loading} data-testid="confirm-delete-swap-btn">
              {loading ? "Deleting..." : "Delete Swap"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
