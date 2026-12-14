// Third-person follow camera for Unity 6 (6000.3), without Cinemachine. Status: untested (no Unity editor available).
// Integrate: put on the camera GameObject, assign `target` (the player's visual root with an interpolated Rigidbody),
// and set `blockers` to the collision layers that should push the camera in. Runs in LateUpdate so it follows the
// interpolated pose. For Cinemachine 3 projects use CinemachineCamera + CinemachineThirdPersonFollow instead
// (see references/unity.md); this script is for projects that own their camera.
using UnityEngine;

[DefaultExecutionOrder(100)]
public sealed class SpringArmCamera : MonoBehaviour
{
    [SerializeField] Transform target;
    [SerializeField] Vector3 pivotOffset = new(0f, 1.6f, 0f);
    [SerializeField] float distance = 4f;
    [SerializeField] float minDistance = 0.4f;
    [SerializeField] float probeRadius = 0.3f;
    [SerializeField, Min(0.001f)] float followHalfLife = 0.12f;
    [SerializeField, Min(0.001f)] float recoverHalfLife = 0.2f;
    [SerializeField] float holdSeconds = 0.25f;
    [SerializeField] LayerMask blockers = ~0;
    [SerializeField] Vector2 pitchLimits = new(-80f, 80f);
    [SerializeField, Range(0f, 1f)] float shakeScale = 1f;

    float yaw, pitch = -10f, arm, hold, trauma, shakeTime;
    Vector3 pivot;
    readonly RaycastHit[] hits = new RaycastHit[8];

    static float Rate(float halfLife) => Mathf.Log(2f) / halfLife;

    void OnEnable()
    {
        arm = distance;
        if (target) pivot = target.position + pivotOffset;
    }

    public void AddTrauma(float amount) => trauma = Mathf.Clamp01(trauma + Mathf.Max(0f, amount));

    public void Snap() { if (target) pivot = target.position + pivotOffset; arm = distance; hold = 0f; }

    /// Feed a look delta in degrees. Mouse deltas are per-frame displacements: do not multiply by Time.deltaTime.
    public void Look(float deltaYaw, float deltaPitch)
    {
        yaw += deltaYaw;
        pitch = Mathf.Clamp(pitch + deltaPitch, pitchLimits.x, pitchLimits.y);
    }

    void LateUpdate()
    {
        float dt = Time.deltaTime;
        if (!target || dt <= 0f) return;

        pivot = Vector3.Lerp(pivot, target.position + pivotOffset, 1f - Mathf.Exp(-Rate(followHalfLife) * dt));
        Quaternion look = Quaternion.Euler(pitch, yaw, 0f);
        Vector3 back = look * Vector3.back;

        float free = SweepDistance(pivot, back, distance);
        if (free < arm) { arm = free; hold = holdSeconds; }
        else
        {
            hold = Mathf.Max(0f, hold - dt);
            if (hold <= 0f) arm = Mathf.Lerp(arm, free, 1f - Mathf.Exp(-Rate(recoverHalfLife) * dt));
        }

        shakeTime += dt;
        trauma = Mathf.Max(0f, trauma - dt);
        float amount = trauma * trauma * shakeScale;
        Quaternion shake = Quaternion.identity;
        if (amount > 0f)
        {
            float t = shakeTime * 12f; // Perlin noise is smooth in time; per-frame Random.value would change with frame rate
            shake = Quaternion.Euler(
                (Mathf.PerlinNoise(t, 0.1f) - 0.5f) * 2f * 1.7f * amount,
                (Mathf.PerlinNoise(t, 7.3f) - 0.5f) * 2f * 1.7f * amount,
                (Mathf.PerlinNoise(t, 13.7f) - 0.5f) * 2f * 2.9f * amount);
        }
        transform.SetPositionAndRotation(pivot + back * arm, look * shake);
    }

    float SweepDistance(Vector3 from, Vector3 dir, float length)
    {
        // SphereCast ignores colliders the sphere already overlaps at the start, so test that case separately.
        if (Physics.CheckSphere(from, probeRadius, blockers, QueryTriggerInteraction.Ignore)) return minDistance;
        int n = Physics.SphereCastNonAlloc(from, probeRadius, dir, hits, length, blockers, QueryTriggerInteraction.Ignore);
        float best = length;
        for (int i = 0; i < n; i++)
        {
            if (hits[i].transform.IsChildOf(target)) continue;
            best = Mathf.Min(best, hits[i].distance);
        }
        return Mathf.Max(minDistance, best);
    }
}
