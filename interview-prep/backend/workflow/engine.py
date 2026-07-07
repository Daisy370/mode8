"""Lightweight DAG workflow engine."""
import asyncio
import inspect
from collections import deque


class Node:
    """A single workflow node."""

    def __init__(self, id: str, name: str, func, description: str = ""):
        self.id = id
        self.name = name
        self.func = func  # async callable(input_data, all_outputs) -> any
        self.description = description

    def __repr__(self):
        return f"Node({self.id})"


class Workflow:
    """A DAG-based workflow definition."""

    def __init__(self, name: str, nodes: list[Node], edges: list[tuple[str, str]]):
        """
        Args:
            name: Workflow name.
            nodes: All nodes in the workflow.
            edges: List of (from_node_id, to_node_id) defining dependencies.
        """
        self.name = name
        self.nodes = {n.id: n for n in nodes}
        self.edges = edges
        self._validate()

    def _validate(self):
        """Check that all edge endpoints exist and no cycles (via Kahn's algorithm)."""
        for src, dst in self.edges:
            if src not in self.nodes:
                raise ValueError(f"Edge source '{src}' not found in nodes")
            if dst not in self.nodes:
                raise ValueError(f"Edge target '{dst}' not found in nodes")

        # Cycle detection via topological sort
        in_degree = {nid: 0 for nid in self.nodes}
        adj = {nid: [] for nid in self.nodes}
        for src, dst in self.edges:
            adj[src].append(dst)
            in_degree[dst] += 1

        queue = deque([nid for nid, deg in in_degree.items() if deg == 0])
        visited = 0
        while queue:
            nid = queue.popleft()
            visited += 1
            for neighbor in adj[nid]:
                in_degree[neighbor] -= 1
                if in_degree[neighbor] == 0:
                    queue.append(neighbor)

        if visited != len(self.nodes):
            raise ValueError("Workflow contains a cycle")

    def topological_layers(self) -> list[list[str]]:
        """Return nodes grouped by topological layers (concurrent within each layer)."""
        in_degree = {nid: 0 for nid in self.nodes}
        adj = {nid: [] for nid in self.nodes}
        for src, dst in self.edges:
            adj[src].append(dst)
            in_degree[dst] += 1

        queue = deque([nid for nid, deg in in_degree.items() if deg == 0])
        layers = []
        while queue:
            layer_size = len(queue)
            layer = []
            for _ in range(layer_size):
                nid = queue.popleft()
                layer.append(nid)
                for neighbor in adj[nid]:
                    in_degree[neighbor] -= 1
                    if in_degree[neighbor] == 0:
                        queue.append(neighbor)
            layers.append(layer)

        return layers


class WorkflowError(Exception):
    """Raised when a workflow node fails."""
    pass


class WorkflowRunner:
    """Runs a Workflow, collecting per-node outputs and tracking status."""

    def __init__(self, workflow: Workflow, node_status_callback=None):
        self.workflow = workflow
        self.node_status_callback = node_status_callback
        self.outputs: dict[str, any] = {}

    async def run(self, input_data: dict) -> dict[str, any]:
        """Execute workflow layer-by-layer, parallel within each layer."""
        self.outputs = {}  # Reset for re-entrant calls
        layers = self.workflow.topological_layers()

        for layer in layers:
            tasks = []
            for nid in layer:
                node = self.workflow.nodes[nid]
                task = self._run_node(node, input_data)
                tasks.append((nid, task))

            results = await asyncio.gather(*[t for _, t in tasks])

            for (nid, _), result in zip(tasks, results):
                # Check for error returns from node functions
                if isinstance(result, dict) and "error" in result:
                    self.outputs[nid] = result
                    await self._notify_node_status(
                        self.workflow.nodes[nid],
                        "failed",
                        output=result,
                        error=result["error"],
                    )
                    raise WorkflowError(
                        f"Node '{nid}' ({self.workflow.nodes[nid].name}) failed: {result['error']}"
                    )
                await self._notify_node_status(self.workflow.nodes[nid], "done", output=result)
                self.outputs[nid] = result

        return self.outputs

    async def _run_node(self, node: Node, input_data: dict):
        """Execute a single node with its dependencies' outputs available."""
        await self._notify_node_status(node, "running", input_data=input_data)
        try:
            return await node.func(input_data, self.outputs)
        except Exception as exc:
            await self._notify_node_status(node, "failed", error=str(exc))
            raise

    async def _notify_node_status(self, node: Node, status: str, input_data=None, output=None, error=None):
        """Notify optional observer when a node status changes."""
        if not self.node_status_callback:
            return
        result = self.node_status_callback(node, status, input_data=input_data, output=output, error=error)
        if inspect.isawaitable(result):
            await result
