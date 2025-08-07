/* eslint-disable @typescript-eslint/no-unused-vars */
"use client";
import { useEffect, useState } from 'react';
import { useUserStore } from '@/store/user-store';
import { useWalletStore } from '@/store/wallet-store';
import { IScheduledPayment } from '@/app/(models)/payment';
import { differenceInHours, format, formatDistanceToNow } from 'date-fns';
import {
    ColumnDef,
    ColumnFiltersState,
    flexRender,
    getCoreRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    SortingState,
    useReactTable,
    VisibilityState,
} from "@tanstack/react-table";
import { ArrowUpDown, ChevronDown, MoreHorizontal, RefreshCw, Filter, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Checkbox } from '@/components/ui/checkbox';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { toast } from 'sonner';

const Scheduled = () => {
    const { id: userId } = useUserStore();
    const { accountId, isConnected } = useWalletStore();
    const [scheduledPayments, setScheduledPayments] = useState<IScheduledPayment[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isManualRefresh, setIsManualRefresh] = useState(false);
    const [sorting, setSorting] = useState<SortingState>([]);
    const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
    const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
    const [rowSelection, setRowSelection] = useState({});

    const columns: ColumnDef<IScheduledPayment>[] = [
        {
            id: "select",
            header: ({ table }) => (
                <Checkbox
                    checked={
                        table.getIsAllPageRowsSelected() ||
                        (table.getIsSomePageRowsSelected() && "indeterminate")
                    }
                    onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
                    aria-label="Select all"
                />
            ),
            cell: ({ row }) => (
                <Checkbox
                    checked={row.getIsSelected()}
                    onCheckedChange={(value) => row.toggleSelected(!!value)}
                    aria-label="Select row"
                />
            ),
            enableSorting: false,
            enableHiding: false,
        },
        {
            accessorKey: "createdAt",
            header: ({ column }) => {
                return (
                    <Button
                        variant="ghost"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                        className='cursor-pointer'
                    >
                        Date Created
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                    </Button>
                )
            },
            cell: ({ row }) => {
                const createdAt = new Date(row.getValue("createdAt"));
                const isOld = differenceInHours(new Date(), createdAt) > 24;
                const display = isOld
                    ? format(createdAt, "MMM d, yyyy h:mm a")
                    : formatDistanceToNow(createdAt, { addSuffix: true });
                return <div>{display}</div>
            },
        },
        {
            accessorKey: "updatedAt",
            header: ({ column }) => {
                return (
                    <Button
                        variant="ghost"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                        className='cursor-pointer'
                    >
                        Date Updated
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                    </Button>
                )
            },
            cell: ({ row }) => {
                const updatedAt = new Date(row.getValue("updatedAt"));
                const isOld = differenceInHours(new Date(), updatedAt) > 24;
                const display = isOld
                    ? format(updatedAt, "MMM d, yyyy h:mm a")
                    : formatDistanceToNow(updatedAt, { addSuffix: true });
                return <div>{display}</div>
            },
        },
        {
            accessorKey: "executionTime",
            header: ({ column }) => {
                return (
                    <Button
                        variant="ghost"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                        className='cursor-pointer'
                    >
                        Executed At
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                    </Button>
                )
            },
            cell: ({ row }) => {
                const executionTime = new Date(row.getValue("executionTime"));
                const display = format(executionTime, "MMM d, yyyy h:mm a")
                return <div>{display}</div>
            },
        },
        {
            accessorKey: "transactionId",
            header: "Transaction Link",
            cell: ({ row }) => {
                const transactionId = row.getValue("transactionId") as string;
                return transactionId ? (
                    <a 
                        href={`https://hashscan.io/testnet/transaction/${transactionId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:underline"
                    >
                        {transactionId.substring(0, 11)}...{transactionId.substring(transactionId.length - 11)}
                    </a>
                ) : (
                    <div className="text-gray-500">-</div>
                );
            },
        },
        {
            accessorKey: "amount",
            header: ({ column }) => {
                return (
                    <Button
                        variant="ghost"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                        className='cursor-pointer'
                    >
                        Amount
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                    </Button>
                )
            },
            cell: ({ row }) => {
                const amount = parseFloat(row.getValue("amount"));
                const formatted = new Intl.NumberFormat("en-US").format(amount);
                return <div className="text-center font-medium">{formatted} HBAR</div>
            },
        },
        {
            accessorKey: "recipientAccountId",
            header: "Recipient",
            cell: ({ row }) => {
                const recipientAccountId = row.getValue("recipientAccountId") as string;
                return <div className="font-mono">{recipientAccountId}</div>
            },
        },
        {
            accessorKey: "status",
            header: "Status",
            cell: ({ row }) => {
                const status = row.getValue("status") as string;
                const statusColors = {
                    "PENDING": "bg-yellow-100 text-yellow-800",
                    "SCHEDULED": "bg-amber-100 text-amber-800",
                    "COMPLETED": "bg-green-100 text-green-800",
                    "FAILED": "bg-red-100 text-red-800",
                    "CANCELLED": "bg-gray-100 text-gray-800",
                };
                return (
                    <div className={`px-2 py-1 rounded-full text-xs font-medium text-center ${statusColors[status as keyof typeof statusColors] || 'bg-gray-100 text-gray-800'}`}>
                        {status}
                    </div>
                );
            },
        },
        {
            id: "actions",
            enableHiding: false,
            cell: ({ row }) => {
                const payment = row.original;
                return (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0 cursor-pointer">
                                <span className="sr-only">Open menu</span>
                                <MoreHorizontal className="h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuItem
                                onClick={() => {
                                    navigator.clipboard.writeText(payment.recipientAccountId.toString());
                                    toast.success('Recipient ID copied to clipboard');
                                }}
                            >
                                Copy Recipient ID
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                );
            },
        },
    ]

    const table = useReactTable({
        data: scheduledPayments,
        columns,
        onSortingChange: setSorting,
        onColumnFiltersChange: setColumnFilters,
        getCoreRowModel: getCoreRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        onColumnVisibilityChange: setColumnVisibility,
        onRowSelectionChange: setRowSelection,
        state: {
            sorting,
            columnFilters,
            columnVisibility,
            rowSelection,
        },
        initialState: {
            pagination: {
                pageSize: 10,
            },
        },
    })

    const fetchScheduledPayments = async (showLoading = false) => {
        if (!userId || !accountId || !isConnected) {
            return;
        }

        try {
            // Only show loading when explicitly requested (manual refresh)
            if (showLoading) {
                setIsLoading(true);
            }

            const response = await fetch(`/api/ai/scheduled?userID=${userId}`, {
                method: "GET",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Wallet ${accountId}`
                }
            });
            
            if (response.ok) {
                const data = await response.json();

                const sortedData = data.sort((a: any, b: any) => {
                    const dateA = new Date(a.createdAt);
                    const dateB = new Date(b.createdAt);
                    return dateB.getTime() - dateA.getTime();
                });

                setScheduledPayments(sortedData);
            } else {
                const errorText = await response.text();
                console.error(`HTTP ${response.status}: ${errorText}`);
            }
        } catch (error) {
            console.error('Error fetching payments:', error);
        } finally {
            if (showLoading) {
                setIsLoading(false);
            }
            // Reset the manual refresh flag
            setIsManualRefresh(false);
        }
    };

    // Manual refresh handler
    const handleManualRefresh = () => {
        setIsManualRefresh(true);
        fetchScheduledPayments(true); // Pass true to show loading
    };

    useEffect(() => {
        // Fetch scheduled payments for the first time (no loading)
        fetchScheduledPayments(false);

        const interval: NodeJS.Timeout = setInterval(() => {
            // Background refresh every minute (no loading)
            fetchScheduledPayments(false);
        }, 60000);
        
        // Cleanup function
        return () => clearInterval(interval);
    }, [userId, accountId, isConnected]);

    // Helper function for getting unique status values
    const getUniqueStatuses = () => {
        const statuses = scheduledPayments.map(scheduled => scheduled.status);
        return [...new Set(statuses)];
    };

    // Helper function untuk clear filters
    const clearFilters = () => {
        table.getColumn("recipientAccountId")?.setFilterValue("");
        table.getColumn("status")?.setFilterValue("");
    };

    // Check if any filters are active
    const hasActiveFilters = () => {
        return  (table.getColumn("recipientAccountId")?.getFilterValue() as string) ||
                (table.getColumn("status")?.getFilterValue() as string);
    };

    // Function to get display name for column
    const getColumnDisplayName = (columnId: string) => {
        const displayNames: { [key: string]: string } = {
            createdAt: "Date Created",
            updatedAt: "Date Updated",
            executionTime: "Executed At",
            transactionId: "Transaction Link",
            amount: "Amount",
            recipientAccountId: "Recipient",
            status: "Status",
        };
        return displayNames[columnId] || columnId;
    };

    if (isLoading && isManualRefresh) {
        return (
            <div className="flex justify-center py-6">
                <RefreshCw className="h-10 w-10 animate-spin text-gray-600" />
            </div>
        );
    }

    return (
        <div className="w-full">
            <div className="flex flex-col space-y-4 py-4">
                {/* Header */}
                <div className="flex justify-between items-center">
                    <h2 className="text-2xl font-bold">Scheduled Payments</h2>
                    <Button onClick={handleManualRefresh} disabled={isLoading} className='cursor-pointer'>
                        <RefreshCw className="h-4 w-4 mr-2" />
                        Refresh
                    </Button>
                </div>

                {/* Filter Section */}
                <div className="flex items-center space-x-4">
                    <div className="flex items-center space-x-2">
                        <Filter className="h-4 w-4 text-gray-500" />
                        <span className="text-sm font-medium">Filters:</span>
                    </div>
                    
                    {/* Recipient Filter */}
                    <div className="flex flex-col space-y-1">
                        <label className="text-xs text-gray-500">Recipient</label>
                        <Input
                            placeholder="Filter by recipient..."
                            value={(table.getColumn("recipientAccountId")?.getFilterValue() as string) ?? ""}
                            onChange={(event) =>
                                table.getColumn("recipientAccountId")?.setFilterValue(event.target.value)
                            }
                            className="w-64"
                        />
                    </div>

                    {/* Status Filter */}
                    <div className="flex flex-col space-y-1">
                        <label className="text-xs text-gray-500">Status</label>
                        <Select
                            value={(table.getColumn("status")?.getFilterValue() as string) ?? ""}
                            onValueChange={(value) => {
                                table.getColumn("status")?.setFilterValue(value === "all" ? "" : value);
                            }}
                        >
                            <SelectTrigger className="w-48 cursor-pointer">
                                <SelectValue placeholder="Select status..." />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all" className='cursor-pointer'>All Statuses</SelectItem>
                                {getUniqueStatuses().map((status) => (
                                    <SelectItem key={status} value={status} className='cursor-pointer'>
                                        <div className="flex items-center">
                                            <div className={`w-2 h-2 rounded-full mr-2 ${
                                                status === "PENDING" ? "bg-yellow-500" :
                                                status === "SCHEDULED" ? "bg-amber-500" :
                                                status === "COMPLETED" ? "bg-green-500" :
                                                status === "FAILED" ? "bg-red-500" :
                                                "bg-gray-500"
                                            }`} />
                                            {status}
                                        </div>
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Clear Filters Button */}
                    {hasActiveFilters() && (
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={clearFilters}
                            className="sm:h-9 h-auto self-end cursor-pointer"
                        >
                            <X className="h-2 w-2 mr-2" />
                            Clear Filters
                        </Button>
                    )}
                </div>

                {/* Table Controls */}
                <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                        <span className="text-sm text-gray-500">
                            Showing {table.getState().pagination.pageIndex * table.getState().pagination.pageSize + 1} - {Math.min((table.getState().pagination.pageIndex + 1) * table.getState().pagination.pageSize, table.getFilteredRowModel().rows.length)} of {table.getFilteredRowModel().rows.length} payments
                        </span>
                    </div>
                    
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline" className='cursor-pointer'>
                                Columns <ChevronDown className="ml-2 h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            {table
                                .getAllColumns()
                                .filter((column) => column.getCanHide())
                                .map((column) => {
                                    return (
                                        <DropdownMenuCheckboxItem
                                            key={column.id}
                                            className="capitalize"
                                            checked={column.getIsVisible()}
                                            onCheckedChange={(value) =>
                                                column.toggleVisibility(!!value)
                                            }
                                        >
                                            {getColumnDisplayName(column.id)}
                                        </DropdownMenuCheckboxItem>
                                    )
                                })}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>

            <div className="rounded-md border">
                <Table>
                    <TableHeader>
                        {table.getHeaderGroups().map((headerGroup) => (
                            <TableRow key={headerGroup.id}>
                                {headerGroup.headers.map((header) => {
                                    return (
                                        <TableHead key={header.id}>
                                            {header.isPlaceholder
                                                ? null
                                                : flexRender(
                                                    header.column.columnDef.header,
                                                    header.getContext()
                                                )}
                                        </TableHead>
                                    )
                                })}
                            </TableRow>
                        ))}
                    </TableHeader>
                    <TableBody>
                        {table.getRowModel().rows?.length ? (
                            table.getRowModel().rows.map((row) => (
                                <TableRow
                                    key={row.id}
                                    data-state={row.getIsSelected() && "selected"}
                                >
                                    {row.getVisibleCells().map((cell) => (
                                        <TableCell key={cell.id}>
                                            {flexRender(
                                                cell.column.columnDef.cell,
                                                cell.getContext()
                                            )}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))
                        ) : (
                            <TableRow>
                                <TableCell
                                    colSpan={columns.length}
                                    className="h-24 text-center"
                                >
                                    No results found.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>
            <div className="flex items-center justify-end space-x-2 py-4">
                <div className="flex-1 text-sm text-muted-foreground">
                    {table.getFilteredSelectedRowModel().rows.length} of{" "}
                    {table.getFilteredRowModel().rows.length} row(s) selected.
                </div>
                <div className="space-x-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => table.previousPage()}
                        disabled={!table.getCanPreviousPage()}
                        className='cursor-pointer'
                    >
                        Previous
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => table.nextPage()}
                        disabled={!table.getCanNextPage()}
                        className='cursor-pointer'
                    >
                        Next
                    </Button>
                </div>
            </div>
        </div>
    )
};

export default Scheduled;