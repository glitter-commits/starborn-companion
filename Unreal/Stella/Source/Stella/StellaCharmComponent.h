#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Engine/DataTable.h"
#include "StellaCharmComponent.generated.h"

class UStaticMesh;
class UStaticMeshComponent;
struct FStreamableHandle;

USTRUCT(BlueprintType)
struct STELLA_API FStellaCharmRow : public FTableRowBase
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Charm") FName CharmID;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Charm") FText DisplayName;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Charm") int32 Sign = 0;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Charm") int32 Variant = 0;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Charm") TSoftObjectPtr<UStaticMesh> Mesh;
};

DECLARE_DYNAMIC_MULTICAST_DELEGATE_TwoParams(FCharmPreview, FName, ID, bool, Success);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FCharmEquip, FName, ID);

UCLASS(ClassGroup=(Stella), meta=(BlueprintSpawnableComponent))
class STELLA_API UStellaCharmComponent : public UActorComponent
{
    GENERATED_BODY()
public:
    UStellaCharmComponent();
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Charm") TObjectPtr<UDataTable> Catalogue;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Charm") float BobCm = 2.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Charm") float BobHz = 0.7f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Charm") float SpinDegreesPerSecond = 18.f;
    UPROPERTY(BlueprintReadOnly, Category="Charm") FName ActiveID;
    UPROPERTY(BlueprintReadOnly, Category="Charm") FName EquippedID;
    UPROPERTY(BlueprintReadOnly, Category="Charm") FName PendingID;
    UPROPERTY(BlueprintAssignable, Category="Charm") FCharmPreview OnPreview;
    UPROPERTY(BlueprintAssignable, Category="Charm") FCharmEquip OnEquipped;
    UFUNCTION(BlueprintCallable, Category="Charm") void Bind(UStaticMeshComponent* Mesh, int32 Rising, FName SavedID);
    UFUNCTION(BlueprintPure, Category="Charm") TArray<FName> Choices() const;
    UFUNCTION(BlueprintCallable, Category="Charm") bool Preview(FName ID);
    UFUNCTION(BlueprintCallable, Category="Charm") bool Equip();
    UFUNCTION(BlueprintCallable, Category="Charm") void Revert();
    UFUNCTION(BlueprintPure, Category="Charm") static FName DefaultID(int32 Rising);
    const FStellaCharmRow* Lookup(FName ID) const;
    virtual void TickComponent(float Delta, ELevelTick Tick, FActorComponentTickFunction* Fn) override;
    virtual void EndPlay(const EEndPlayReason::Type Reason) override;
private:
    UPROPERTY(Transient) TObjectPtr<UStaticMeshComponent> Display;
    UPROPERTY(Transient) TObjectPtr<UStaticMesh> WornMesh;
    TSharedPtr<FStreamableHandle> Pending;
    uint64 Generation=0;
    bool bInitialLoad=false;
    bool Request(FName ID, bool Initial);
    double Phase=0, Yaw=0;
    void Cancel();
    void Finish(uint64 Ticket, FName ID, FSoftObjectPath Path);
};
