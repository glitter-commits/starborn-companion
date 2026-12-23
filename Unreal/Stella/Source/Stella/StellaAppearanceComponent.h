#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Engine/DataTable.h"
#include "StellaAppearanceComponent.generated.h"

class USkeletalMesh;
class USkeletalMeshComponent;
class UTexture2D;
class UAnimInstance;
struct FStreamableHandle;

UENUM(BlueprintType)
enum class EStellaUnlock : uint8 { Default, Bazaar, Zodiac, Mars };

USTRUCT(BlueprintType)
struct STELLA_API FStellaVariantRow : public FTableRowBase
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") FName VariantID;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") FText DisplayName;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") TSoftObjectPtr<USkeletalMesh> HeadMesh;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") FLinearColor PrimaryRobeColour = FLinearColor::White;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") FLinearColor SecondaryTrimColour = FLinearColor::White;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") FLinearColor AccentGlowColour = FLinearColor::White;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") TSoftObjectPtr<UTexture2D> PatternTexture;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella", meta=(ClampMin="0",ClampMax="1")) float MetallicTrimStrength = 0.5f;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") FLinearColor HairTint = FLinearColor::White;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") FLinearColor EyeTint = FLinearColor::White;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") EStellaUnlock UnlockCondition = EStellaUnlock::Default;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") FName Sign;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") int32 RequiredMilestones = 0;
};

USTRUCT(BlueprintType)
struct STELLA_API FStellaRobeRow : public FTableRowBase
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") FName RobeID;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") FText DisplayName;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") FText Description;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") FLinearColor PrimaryRobeColour = FLinearColor::White;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") FLinearColor DefaultSunColour = FLinearColor::White;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") FLinearColor SecondaryTrimColour = FLinearColor::White;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") FLinearColor AccentGlowColour = FLinearColor::White;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") float MetallicTrimStrength = 0.35f;
};

USTRUCT(BlueprintType)
struct STELLA_API FStellaInventory
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Inventory") FName SunSign;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Inventory") FName MoonSign;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Inventory") bool bOwnsZodiacRobe = false;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Inventory") TArray<FName> OwnedProductIDs;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Inventory") int32 CompletedMarsMilestones = 0;
    bool Allows(const FStellaVariantRow& Row) const;
};

DECLARE_DYNAMIC_MULTICAST_DELEGATE_TwoParams(FStellaSwap, FName, VariantID, bool, Success);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FStellaEquipped, FName, VariantID);

UCLASS(ClassGroup=(Stella), meta=(BlueprintSpawnableComponent))
class STELLA_API UStellaAppearanceComponent : public UActorComponent
{
    GENERATED_BODY()
public:
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") TObjectPtr<UDataTable> Variants;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Stella") TObjectPtr<UDataTable> Robes;
    UPROPERTY(BlueprintReadOnly, Category="Stella") FName ActiveRobe;
    UPROPERTY(BlueprintReadOnly, Category="Stella") FName EquippedRobe;
    UFUNCTION(BlueprintPure, Category="Stella") FName DefaultHeadID() const;
    UFUNCTION(BlueprintPure, Category="Stella") TArray<FName> UnlockedRobes() const;
    UFUNCTION(BlueprintCallable, Category="Stella") bool PreviewRobe(FName ID);
    UFUNCTION(BlueprintCallable, Category="Stella") void EquipRobe();
    UFUNCTION(BlueprintCallable, Category="Stella") void RevertRobe();
    const FStellaRobeRow* LookupRobe(FName ID) const;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Stella") TSubclassOf<UAnimInstance> CopyPoseClass;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Stella") TSubclassOf<UAnimInstance> HeadPhysicsClass;
    UPROPERTY(BlueprintAssignable, Category="Stella") FStellaSwap OnSwap;
    UPROPERTY(BlueprintAssignable, Category="Stella") FStellaEquipped OnEquipped;
    UPROPERTY(BlueprintReadOnly, Category="Stella") FName ActiveID;
    UPROPERTY(BlueprintReadOnly, Category="Stella") FName EquippedID;
    UPROPERTY(BlueprintReadOnly, Category="Stella") FName PendingID;
    UFUNCTION(BlueprintCallable, Category="Stella") void BindMeshes(USkeletalMeshComponent* BodyMesh, USkeletalMeshComponent* HeadMesh);
    UPROPERTY(BlueprintReadOnly, Category="Stella") bool bFullRigPreview = false;
    UFUNCTION(BlueprintCallable, Category="Stella") void BindFullRig(USkeletalMeshComponent* Mesh);
    UFUNCTION(BlueprintCallable, Category="Stella") void SetInventory(const FStellaInventory& Value);
    UFUNCTION(BlueprintPure, Category="Stella") TArray<FName> Unlocked() const;
    UFUNCTION(BlueprintCallable, Category="Stella") bool Preview(FName ID);
    UFUNCTION(BlueprintCallable, Category="Stella") bool Equip();
    UFUNCTION(BlueprintCallable, Category="Stella") void Revert();
    UFUNCTION(BlueprintCallable, Category="Stella") void Face(FName Target, float Weight);
    const FStellaVariantRow* Lookup(FName ID) const;
    virtual void EndPlay(const EEndPlayReason::Type Reason) override;
private:
    UPROPERTY(Transient) TObjectPtr<USkeletalMeshComponent> Body;
    UPROPERTY(Transient) TObjectPtr<USkeletalMeshComponent> Head;
    UPROPERTY(Transient) FStellaInventory Inventory;
    TMap<FName,float> FaceWeights;
    TSharedPtr<FStreamableHandle> Pending;
    uint64 Generation = 0;
    bool AllowsRobe(FName ID) const;
    void ApplyRobe();
    void Cancel();
    void Finish(uint64 Ticket, FName ID, FSoftObjectPath MeshPath, FSoftObjectPath PatternPath);
};
